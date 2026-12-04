"use server";

// V23 B1: one tap on the chick vaccination checklist. Saves at once and answers in plain words naming the farm; returns what
// was there before so the screen can offer Undo for 10 seconds. Never in "Both" (nothing is written there).
import { revalidatePath } from "next/cache";
import { getFarm } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, forFarm } from "@/lib/farm";
import { recordStep, type StepMark } from "@/lib/medicines/planStore";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy } from "@/lib/format";

export interface StepAnswer { ok: boolean; message: string; before?: StepMark; now?: StepMark }
const iso = /^\d{4}-\d{2}-\d{2}$/;
const FAILED = "That could not be saved just now. Nothing was changed. Try again in a moment.";

export async function markChickStep(batchId: number, templateId: number, mark: StepMark, undo = false): Promise<StepAnswer> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  if (!Number.isInteger(batchId) || !Number.isInteger(templateId)) return { ok: false, message: "Something was missing. Open the batch again." };
  const given = mark.given == null ? null : String(mark.given);
  const reason = mark.reason == null ? null : String(mark.reason).replace(/\s+/g, " ").trim().slice(0, 120) || null;
  if (given != null && !iso.test(given)) return { ok: false, message: "Choose the date it was given." };
  if (given != null && given > todayIST()) return { ok: false, message: "That date is in the future. Choose the date it was given." };
  if (mark.reason != null && reason == null && !undo) return { ok: false, message: "Write a short reason (for example: vet said not needed, vaccine not available)." };
  try {
    const res = await recordStep(farm, batchId, templateId, { given, reason });
    if (!res.ok) return { ok: false, message: res.message };
    revalidatePath("/medicines");
    revalidatePath(`/medicines/plan/${batchId}`);
    revalidatePath("/today");
    const what = undo ? `${res.name}: taken back.` : given ? `${res.name} done on ${dmy(given)}.` : reason ? `${res.name} marked not given (${reason}).` : `${res.name}: back to not recorded.`;
    return { ok: true, message: forFarm(farm, what), before: res.before, now: { given, reason } };
  } catch {
    return { ok: false, message: FAILED };
  }
}
