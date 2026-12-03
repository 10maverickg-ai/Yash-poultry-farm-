"use server";

import { getFarm } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, forFarm } from "@/lib/farm";

import { withTransaction } from "@/lib/db";
import { setItemRules } from "@/lib/medicines/boosterStore";
import { validateItem, validateAlias } from "@/lib/medicines/catalogue";
import { addAlias, createItem, deleteItemIfUnused, isClash, listCatalogue, removeAlias, setActive, setConfirmed, updateItem } from "@/lib/medicines/catalogueStore";

export interface ItemState { ok: boolean; message: string; deleted?: boolean }
const STR = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");
const fields = (f: FormData) => ({ name: STR(f, "name"), kind: STR(f, "kind"), purpose: STR(f, "purpose"), route: STR(f, "route"), dose: STR(f, "dose"), brand: STR(f, "brand"), unit: STR(f, "unit"), note: STR(f, "note") });
const FAILED = "That could not be saved just now. Nothing on your screen was lost; try again in a moment.";

// A new list item. Typed in by hand it is marked "to confirm" unless the owner says he has checked it.
export async function addCatalogueItem(_prev: ItemState | null, formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const items = await listCatalogue(farm);
    const v = validateItem(fields(formData), items);
    if (!v.ok) return { ok: false, message: v.errors.join(" ") };
    const checked = STR(formData, "checked") === "yes";
    await withTransaction((c) => createItem(farm, c, v.item, !checked));
    return { ok: true, message: forFarm(farm, `Added “${v.item.name}” to the list${checked ? "" : " (marked “to confirm” until you check it)"}.`) };
  } catch (e) {
    return { ok: false, message: isClash(e) ? "That name is already in the list." : FAILED };
  }
}

export async function saveCatalogueItem(id: number, _prev: ItemState | null, formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const items = await listCatalogue(farm);
    const self = items.find((i) => i.id === id);
    if (!self) return { ok: false, message: "That item is no longer in the list." };
    const f = fields(formData);
    // the type cannot change once register lines use the item (the lines keep the type they were saved with)
    if (self.used > 0) f.kind = self.kind;
    const v = validateItem(f, items, id);
    if (!v.ok) return { ok: false, message: v.errors.join(" ") };
    await updateItem(farm, id, v.item);
    await setConfirmed(farm, id, STR(formData, "still_to_confirm") !== "yes");
    return { ok: true, message: forFarm(farm, "Saved.") };
  } catch (e) {
    return { ok: false, message: isClash(e) ? "That name is already in the list." : FAILED };
  }
}

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export async function confirmCatalogueItem(id: number, _prev: ItemState | null, _formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    await setConfirmed(farm, id, true);
    return { ok: true, message: forFarm(farm, "Marked as confirmed.") };
  } catch {
    return { ok: false, message: FAILED };
  }
}

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export async function setCatalogueActive(id: number, active: boolean, _prev: ItemState | null, _formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    await setActive(farm, id, active);
    return { ok: true, message: forFarm(farm, active ? "It is in the pick list again." : "It no longer shows in the pick list. Old lines keep their name.") };
  } catch {
    return { ok: false, message: FAILED };
  }
}

export async function deleteCatalogueItem(id: number, _prev: ItemState | null, formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  if (STR(formData, "confirm") !== "yes") return { ok: false, message: "Tick “Yes, remove it from the list” first." };
  try {
    const ok = await deleteItemIfUnused(farm, id);
    return ok ? { ok: true, deleted: true, message: forFarm(farm, "Removed from the list.") } : { ok: false, message: "It is used by register lines or the chick plan, so it cannot be removed. Take it out of the pick list instead." };
  } catch {
    return { ok: false, message: FAILED };
  }
}

export async function addAliasAction(id: number, _prev: ItemState | null, formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const items = await listCatalogue(farm);
    if (!items.some((i) => i.id === id)) return { ok: false, message: "That item is no longer in the list." };
    const v = validateAlias(STR(formData, "alias"), items, id);
    if (!v.ok) return { ok: false, message: v.error };
    await withTransaction((c) => addAlias(farm, c, id, v.alias));
    return { ok: true, message: forFarm(farm, `“${v.alias}” now means this item.`) };
  } catch (e) {
    return { ok: false, message: isClash(e) ? "That spelling already means an item in the list." : FAILED };
  }
}

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export async function removeAliasAction(aliasId: number, _prev: ItemState | null, _formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    await removeAlias(farm, aliasId);
    return { ok: true, message: forFarm(farm, "That spelling was removed.") };
  } catch {
    return { ok: false, message: FAILED };
  }
}


// Which boosters this list item counts for (an item ticked here counts as that booster when the last date of a flock is worked out).
export async function saveBoosterRules(id: number, _prev: ItemState | null, formData: FormData): Promise<ItemState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const ids = formData.getAll("rule").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
    await setItemRules(farm, id, ids);
    return { ok: true, message: forFarm(farm, "Saved.") };
  } catch {
    return { ok: false, message: FAILED };
  }
}
