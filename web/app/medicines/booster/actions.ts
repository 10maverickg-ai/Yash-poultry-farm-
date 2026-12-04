"use server";

// V23 B2: "Booster / top dressing given". What, which flocks, the date, a note. No cost or quantity (inside the feed price).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getFarm } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, forFarm } from "@/lib/farm";
import { hideEntry, saveBoosterEntry, type LineKind } from "@/lib/medicines/boosterLines";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy } from "@/lib/format";

export interface BoosterAnswer { ok: boolean; message: string; savedKey?: number; /** the entry that was changed (an edit) */ replaced?: string }
const iso = /^\d{4}-\d{2}-\d{2}$/;
const FAILED = "That could not be saved just now. Nothing was changed. Try again in a moment.";
const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveBooster(_prev: BoosterAnswer | null, fd: FormData): Promise<BoosterAnswer> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  const pick = clean(fd.get("what"), 200);
  let item = "";
  let kind: LineKind | "" = "";
  if (pick === "__other") {
    item = clean(fd.get("other_name"), 80);
    kind = fd.get("other_kind") === "vaccine" ? "vaccine" : fd.get("other_kind") === "medicine" ? "medicine" : "";
    if (!item) return { ok: false, message: "Type the name of what was given (as written on the packet or in the register)." };
    if (!kind) return { ok: false, message: "Say what it is: a booster (vaccine) or a top dressing (medicine)." };
  } else {
    const m = /^(vaccine|medicine)\|(.+)$/.exec(pick);
    if (!m) return { ok: false, message: "Choose what was given (step 1), or “Other” and type its name." };
    kind = m[1] as LineKind;
    item = m[2];
  }
  const wholeFarm = fd.get("whole") === "1";
  const flockIds = [...new Set(fd.getAll("flock_id").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))];
  if (!wholeFarm && flockIds.length === 0) return { ok: false, message: "Choose the whole farm, or tick at least one flock (step 2)." };
  const date = String(fd.get("date") ?? "");
  if (!iso.test(date)) return { ok: false, message: "Choose the date it was given (step 3)." };
  if (date > todayIST()) return { ok: false, message: "That date is in the future. Choose the date it was given." };
  const note = clean(fd.get("note"), 200) || null;
  const replace = clean(fd.get("replace"), 80) || null;
  try {
    const res = await saveBoosterEntry(farm, { item, kind, wholeFarm, flockIds: wholeFarm ? [] : flockIds, date, note }, replace);
    if (!res.ok) return { ok: false, message: res.message };
    revalidatePath("/medicines");
    revalidatePath("/medicines/booster");
    const who = wholeFarm ? "the whole farm" : `${flockIds.length} flock${flockIds.length === 1 ? "" : "s"}`;
    return { ok: true, message: forFarm(farm, `${replace ? "changed" : "saved"}. ${item} for ${who} on ${dmy(date)}.`), savedKey: Date.now(), replaced: replace ?? undefined };
  } catch {
    return { ok: false, message: FAILED };
  }
}

export async function removeBooster(key: string, _prev: BoosterAnswer | null, _fd: FormData): Promise<BoosterAnswer> {
  void _fd;
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was changed.` };
  let item: string;
  try {
    const res = await hideEntry(farm, key);
    if (!res.ok) return { ok: false, message: res.message };
    item = res.item;
  } catch {
    return { ok: false, message: FAILED };
  }
  revalidatePath("/medicines");
  revalidatePath("/medicines/booster");
  // the removed row leaves the list, so the answer is shown above the list (the page reads ?removed=)
  redirect(`/medicines/booster?removed=${encodeURIComponent(item.slice(0, 80))}#bk-last-h`);
}
