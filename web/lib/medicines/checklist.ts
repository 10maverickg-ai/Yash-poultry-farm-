// V23 B1 (owner, 4 Dec 2026): the chick vaccination plan as a checklist. Pure functions, no database (scripts/meds-check.mts
// tests them). The steps are the owner's own plan (vaccination_schedule_template, migration 0051); dates come from the batch's
// arrival date (day 1 = the day the chicks arrive). Nothing here invents a step or a date.
//
// Colours (always also written in words):
//   green  "Done"            the step was given (with the date);
//   grey   "Not given"       the owner marked it not given, with a short reason;
//   amber  "Due now"         from 3 days before its day (or the first day of its window) to 3 days after its last day;
//   red    "Overdue"         4 to 7 days after its last day and not recorded;
//   grey   "Not recorded"    more than 7 days after its last day and nothing recorded (older batches, or batches added later:
//                            no wall of red; red is only for steps due in the last 7 days);
//   plain  "Coming"          more than 3 days away.
import { dmy } from "@/lib/format";

export const DUE_SOON_DAYS = 3;
export const RED_UNTIL_DAYS = 7;

export type CheckStatus = "done" | "not_given" | "due" | "overdue" | "not_recorded" | "coming";

const dayNo = (d: string) => Math.round(Date.parse(d + "T00:00:00Z") / 86400000);
export const addDays = (d: string, n: number): string => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
/** Day of age: day 1 is the arrival day. */
export const dayOfAge = (arrival: string, today: string): number => dayNo(today) - dayNo(arrival) + 1;

export function checkStatus(s: { due: string; windowEnd: string | null; givenDate: string | null; notGivenReason: string | null }, today: string): CheckStatus {
  if (s.givenDate) return "done";
  if (s.notGivenReason) return "not_given";
  const last = s.windowEnd ?? s.due;
  const t = dayNo(today);
  if (t < dayNo(s.due) - DUE_SOON_DAYS) return "coming";
  const late = t - dayNo(last);
  if (late <= DUE_SOON_DAYS) return "due";
  if (late <= RED_UNTIL_DAYS) return "overdue";
  return "not_recorded";
}

export const STATUS_WORDS: Record<CheckStatus, string> = {
  done: "Done",
  not_given: "Not given",
  due: "Due now",
  overdue: "Overdue",
  not_recorded: "Not recorded",
  coming: "Coming",
};

export interface PlanTemplateStep { templateId: number; catalogueId: number; name: string; kind: "vaccine" | "medicine" | "management"; purpose: string | null; dayFrom: number; dayTo: number | null; note: string | null; needsConfirmation: boolean; sort: number }
export interface RecordedStep { templateId: number; rowId: number; givenDate: string | null; notGivenReason: string | null }
export interface CheckStep extends PlanTemplateStep { due: string; windowEnd: string | null; rowId: number | null; givenDate: string | null; notGivenReason: string | null; status: CheckStatus }

/** The batch's checklist, in date order: every step of the plan with its date and what was recorded for it. */
export function checklist(template: PlanTemplateStep[], arrival: string, recorded: RecordedStep[], today: string): CheckStep[] {
  const rec = new Map(recorded.map((r) => [r.templateId, r]));
  return [...template]
    .sort((a, b) => a.dayFrom - b.dayFrom || a.sort - b.sort || a.templateId - b.templateId)
    .map((t) => {
      const r = rec.get(t.templateId);
      const due = addDays(arrival, t.dayFrom - 1);
      const windowEnd = t.dayTo != null ? addDays(arrival, t.dayTo - 1) : null;
      const givenDate = r?.givenDate ?? null;
      const notGivenReason = r?.notGivenReason ?? null;
      return { ...t, due, windowEnd, rowId: r?.rowId ?? null, givenDate, notGivenReason, status: checkStatus({ due, windowEnd, givenDate, notGivenReason }, today) };
    });
}

export interface ChecklistCounts { total: number; done: number; notGiven: number; due: number; overdue: number; notRecorded: number; coming: number }
export function countSteps(steps: CheckStep[]): ChecklistCounts {
  const c: ChecklistCounts = { total: steps.length, done: 0, notGiven: 0, due: 0, overdue: 0, notRecorded: 0, coming: 0 };
  for (const s of steps) {
    if (s.status === "done") c.done++;
    else if (s.status === "not_given") c.notGiven++;
    else if (s.status === "due") c.due++;
    else if (s.status === "overdue") c.overdue++;
    else if (s.status === "not_recorded") c.notRecorded++;
    else c.coming++;
  }
  return c;
}

export const dayWords = (dayFrom: number, dayTo: number | null): string => (dayTo != null ? `Day ${dayFrom} to ${dayTo}` : `Day ${dayFrom}`);
const wd = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
export const dueWords = (due: string, windowEnd: string | null): string => (windowEnd ? `${wd(due)} ${dmy(due)} to ${wd(windowEnd)} ${dmy(windowEnd)}` : `${wd(due)} ${dmy(due)}`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "14 Sep" (the year only when it is not this year's). */
export function shortDate(iso: string, today: string): string {
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${y !== today.slice(0, 4) ? ` ${y}` : ""}`;
}

/** Which batches are shown on the plan list: still in the chick shed, or young enough to still have plan steps (+ 30 days). */
export function batchOnPlanList(b: { arrival: string; status: string }, lastPlanDay: number, today: string): boolean {
  const age = dayOfAge(b.arrival, today);
  if (age < -30) return false; // registered far ahead: shown when it is near
  return b.status === "in_chick_shed" || age <= lastPlanDay + 30;
}

export interface ChickOverdueAlert { id: string; title: string; detail: string; href: string }
/**
 * V23 B3: the only medicine alert left (owner: nobody records layer boosters any more): chick plan steps that are OVERDUE by the
 * rule above (4 to 7 days after their last day, nothing recorded). One line per batch. Steps long past ("Not recorded") and
 * steps due now raise no alert.
 */
export function chickOverdueAlerts(batches: { id: number; arrival: string; steps: CheckStep[] }[], today: string, farmWord: string): ChickOverdueAlert[] {
  const out: ChickOverdueAlert[] = [];
  for (const b of batches) {
    const over = b.steps.filter((s) => s.status === "overdue");
    if (!over.length) continue;
    const names = [...new Set(over.map((s) => s.name))];
    out.push({
      id: `chick-overdue-${b.id}`,
      title: `Chick batch of ${dmy(b.arrival)} (day ${dayOfAge(b.arrival, today)}): ${over.length} vaccination step${over.length === 1 ? "" : "s"} overdue.`,
      detail: `${names.join(", ")} ${over.length === 1 ? "is" : "are"} more than ${DUE_SOON_DAYS} days past ${over.length === 1 ? "its" : "their"} day and not recorded on ${farmWord}. Open the plan and tap Done (with the date) or Not given.`,
      href: `/medicines/plan/${b.id}`,
    });
  }
  return out;
}
