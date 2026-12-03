// V22: which farm THIS request is for. Read from the "farm" cookie on every request (no shared variable), so one person's
// choice never changes what another request sees. Writes must use writeFarm(): in "Both" there is no farm to write to.
import { cookies } from "next/headers";
import { CHOOSE_FARM_FIRST, FARM_COOKIE, parseFarmChoice, type FarmChoice, type FarmCode } from "./farm";

export async function getFarmChoice(): Promise<FarmChoice> {
  const jar = await cookies();
  return parseFarmChoice(jar.get(FARM_COOKIE)?.value);
}

/** The one farm this screen is for, or null when the switch is on "Both". */
export async function getFarm(): Promise<FarmCode | null> {
  const c = await getFarmChoice();
  return c === "ALL" ? null : c;
}

export class ChooseFarmError extends Error {
  constructor() {
    super(CHOOSE_FARM_FIRST);
    this.name = "ChooseFarmError";
  }
}

/** For anything that saves: the farm to save to. Throws ChooseFarmError in "Both" (nothing is written). */
export async function writeFarm(): Promise<FarmCode> {
  const f = await getFarm();
  if (!f) throw new ChooseFarmError();
  return f;
}
