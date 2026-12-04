"use server";

import { getFarm } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, forFarm } from "@/lib/farm";

import { withTransaction } from "@/lib/db";
import { createPlanForBatch, setStepGiven } from "@/lib/medicines/chickStore";

export interface PlanState { ok: boolean; message: string }
const iso = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const FAILED = "That could not be saved just now. Try again in a moment.";

// "Make the plan": only when the owner taps it (existing batches get nothing automatically). Steps already made are kept.
/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export async function makeChickPlan(batchId: number, _prev: PlanState | null, _formData: FormData): Promise<PlanState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const n = await withTransaction((c) => createPlanForBatch(farm, c, batchId));
    return n > 0 ? { ok: true, message: forFarm(farm, `The plan was made: ${n} step${n === 1 ? "" : "s"}.`) } : { ok: false, message: "Nothing was added: the plan for this batch is already made." };
  } catch {
    return { ok: false, message: FAILED };
  }
}

// Tick a step off with the date it was really done (never assumed). A date in the future is refused.
export async function tickStep(id: number, _prev: PlanState | null, formData: FormData): Promise<PlanState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const d = String(formData.get("given_date") ?? "");
  if (!iso.test(d)) return { ok: false, message: "Choose the date it was done." };
  if (d > today()) return { ok: false, message: "That date is in the future. Choose the date it was done." };
  try {
    return (await setStepGiven(farm, id, d)) ? { ok: true, message: forFarm(farm, "Ticked off.") } : { ok: false, message: "That step is no longer in the plan." };
  } catch {
    return { ok: false, message: FAILED };
  }
}

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export async function untickStep(id: number, _prev: PlanState | null, _formData: FormData): Promise<PlanState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    return (await setStepGiven(farm, id, null)) ? { ok: true, message: forFarm(farm, "Taken back: the step is open again.") } : { ok: false, message: "That step is no longer in the plan." };
  } catch {
    return { ok: false, message: FAILED };
  }
}
