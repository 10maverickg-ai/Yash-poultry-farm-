"use client";

// V23 B1: the chick vaccination plan of one batch as a checklist, in date order. One idea per row: the vaccine (disease in
// small text), its day and date, and its state in colour AND in words. A step that is due or late has two big buttons
// ("Done today", "Done on another day") and a small "Not given"; a step long past with nothing recorded is grey "Not recorded"
// with "It was given (enter date)" and "Not given" (no wall of red). A tap saves at once; Undo shows for 10 seconds.
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markChickStep, type StepAnswer } from "@/app/medicines/plan/actions";
import { dmy } from "@/lib/format";
import { STATUS_WORDS, checkStatus, dayWords, dueWords, type CheckStatus, type CheckStep } from "@/lib/medicines/checklist";

const fmt = dmy; // the same date words as the answer line ("04 Dec 2026")
type Mark = { given: string | null; reason: string | null };

export function ChickChecklist({ batchId, steps, today, canWrite }: { batchId: number; steps: CheckStep[]; today: string; canWrite: boolean }) {
  return (
    <ol className="ck-list" aria-label="Vaccination plan, in date order">
      {steps.map((s) => (
        <StepRow key={s.templateId} batchId={batchId} step={s} today={today} canWrite={canWrite} />
      ))}
    </ol>
  );
}

function StepRow({ batchId, step, today, canWrite }: { batchId: number; step: CheckStep; today: string; canWrite: boolean }) {
  const router = useRouter();
  const [mark, setMark] = useState<Mark>({ given: step.givenDate, reason: step.notGivenReason });
  const [answer, setAnswer] = useState<StepAnswer | null>(null);
  const [undo, setUndo] = useState<Mark | null>(null); // what to go back to, while the 10 seconds run
  const [open, setOpen] = useState<"date" | "skip" | "change" | null>(null);
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const status: CheckStatus = checkStatus({ due: step.due, windowEnd: step.windowEnd, givenDate: mark.given, notGivenReason: mark.reason }, today);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(t);
  }, [undo]);

  const save = (next: Mark, isUndo = false) =>
    start(async () => {
      const res = await markChickStep(batchId, step.templateId, next, isUndo);
      setAnswer(res);
      if (res.ok) {
        setMark(next);
        setOpen(null);
        setUndo(isUndo ? null : res.before ?? { given: null, reason: null });
        router.refresh(); // the counts at the top of the page
      }
    });

  const late = status === "due" || status === "overdue" || status === "not_recorded";
  const task = step.kind === "management"; // a farm task (debeaking, nail cutting) is "done", not "given"
  const old = status === "not_recorded"; // long past: smaller buttons, so an older batch is not a wall of green
  return (
    <li className={`ck-row ck-${status}`}>
      <div className="ck-head">
        <span className="ck-name">
          <b>{step.name}</b>
          {step.kind === "management" && <span className="muted"> (farm task)</span>}
          {step.purpose && <span className="ck-purpose">{step.purpose}</span>}
        </span>
        <span className={`ck-pill ck-pill-${status}`}>{STATUS_WORDS[status]}</span>
      </div>
      <div className="ck-when">
        {dayWords(step.dayFrom, step.dayTo)} · {dueWords(step.due, step.windowEnd)}
        {step.note && <span className="ck-note"> · {step.note}</span>}
      </div>
      {status === "done" && <div className="ck-state">{task ? "Done" : "Given"} on <b>{fmt(mark.given!)}</b></div>}
      {status === "not_given" && <div className="ck-state">{task ? "Not done" : "Not given"}: {mark.reason}</div>}
      {old && <div className="ck-state muted">Nothing was recorded for this step.</div>}

      {canWrite && late && open === null && (
        <div className="ck-buttons">
          {status !== "not_recorded" && (
            <button type="button" className="ck-big" disabled={pending} onClick={() => save({ given: today, reason: null })}>Done today</button>
          )}
          <button type="button" className={old ? "ck-small ck-old" : "ck-big btn-secondary"} disabled={pending} onClick={() => setOpen("date")}>
            {old ? (task ? "It was done (enter date)" : "It was given (enter date)") : "Done on another day"}
          </button>
          <button type="button" className="ck-small btn-secondary" disabled={pending} onClick={() => setOpen("skip")}>{old ? (task ? "Not done" : "Not given") : "Not given / skip"}</button>
        </div>
      )}
      {canWrite && open === "date" && (
        <div className="ck-form">
          <label className="field"><span>The day it was {task ? "done" : "given"}</span><input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
          <div className="ck-buttons">
            <button type="button" className="ck-big" disabled={pending || !date} onClick={() => save({ given: date, reason: null })}>Save the date</button>
            <button type="button" className="ck-small btn-secondary" onClick={() => setOpen(null)}>Cancel</button>
          </div>
        </div>
      )}
      {canWrite && open === "skip" && (
        <div className="ck-form">
          <label className="field"><span>Why was it not {task ? "done" : "given"}? <span className="hint">(a few words)</span></span><input type="text" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="vet said not needed" /></label>
          <div className="ck-buttons">
            <button type="button" className="ck-big" disabled={pending || !reason.trim()} onClick={() => save({ given: null, reason: reason.trim() })}>{task ? "Save: not done" : "Save: not given"}</button>
            <button type="button" className="ck-small btn-secondary" onClick={() => setOpen(null)}>Cancel</button>
          </div>
        </div>
      )}
      {canWrite && (status === "done" || status === "not_given") && !undo && open === null && (
        <button type="button" className="ck-link" onClick={() => { setDate(mark.given ?? today); setOpen("change"); }}>Wrong? Change it</button>
      )}
      {canWrite && open === "change" && (
        <div className="ck-form">
          <label className="field"><span>The day it was {task ? "done" : "given"}</span><input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
          <div className="ck-buttons">
            <button type="button" className="ck-big" disabled={pending || !date} onClick={() => save({ given: date, reason: null })}>Save the date</button>
            <button type="button" className="ck-small btn-secondary" disabled={pending} onClick={() => save({ given: null, reason: null })}>Take it back (nothing recorded)</button>
            <button type="button" className="ck-small btn-secondary" onClick={() => setOpen(null)}>Cancel</button>
          </div>
        </div>
      )}
      {answer && (
        <div className={answer.ok ? "saved-banner ck-answer" : "error-banner ck-answer"} role="status" aria-live="polite">
          {answer.message}
          {answer.ok && undo && (
            <button type="button" className="ck-undo" disabled={pending} onClick={() => save(undo, true)}>Undo</button>
          )}
        </div>
      )}
    </li>
  );
}
