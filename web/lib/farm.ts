// V22: the two farms in one app. This is the ONLY file that spells a farm code; every other file takes the farm as a value
// (scripts/farm-code-check.mts fails the build checks if one does not). Nothing here changes while the app runs: which farm a
// screen shows is read per request from the "farm" cookie (lib/farmRequest.ts), never kept in a shared variable.

import { FEED_STOCKS } from "@/lib/feedStocks";

export const FARM_CODES = ["YPF", "APF"] as const;
export type FarmCode = (typeof FARM_CODES)[number];
/** What the switch at the top can be on: one farm, or "ALL" (both farms side by side, read-only). */
export type FarmChoice = FarmCode | "ALL";
export const BOTH: FarmChoice = "ALL";

export const DEFAULT_FARM: FarmCode = "YPF";
/** The other farm owned by the same family, next door (birds and chicks move between the two). */
export const YASH: FarmCode = "YPF";
export const ANIL: FarmCode = "APF";

export interface FarmInfo {
  code: FarmCode;
  /** full name, as on the farms table */
  name: string;
  /** what the switch and the messages say */
  short: string;
  /** the header colour, so the farm on screen is visible at a glance */
  colour: string;
  /** the short name in Hindi (WhatsApp alerts) */
  hindi: string;
  /**
   * V22 B: the biggest egg sale that is a LOCAL sale (rate + ₹0.01 an egg); a bigger one is Farmfresh (rate − ₹0.03).
   * Yash farm: 150 eggs (unchanged). Anil farm: 15,000 eggs = 500 trays (V22c, owner 4 Dec 2026).
   * Only a NEW sales row is typed with it: a stored sales row's type and price are never changed by the app.
   */
  localSaleMaxEggs: number;
  /**
   * V22c (owner, 4 Dec 2026): how a NEW sales row made from a ledger sale line (big or small egg ledger, the same rule for
   * both) gets its kind.
   *  "category" (Yash farm, unchanged): a line categorised local_sale is local; else a lot up to localSaleMaxEggs, or a
   *    label that says "local", is local; anything else is Farmfresh.
   *  "size" (Anil farm): a buyer in farmfreshBuyers (or a label naming Farmfresh) is Farmfresh at any size; anyone else is
   *    local up to localSaleMaxEggs and Farmfresh above it. The line's sale / local sale category is not used.
   */
  saleRule: "category" | "size";
  /** V22c: buyers who are always Farmfresh, as written in the ledger (Anil farm: Javed). */
  farmfreshBuyers: string[];
  /** V22c: sales.transaction_type of a local sale. Yash farm: 'other' with buyer "Local" (as its corrected rows); Anil
   *  farm: 'local' (as its stored rows). Farmfresh is 'sale_farmfresh' on both farms. */
  localSaleType: "other" | "local";
  /**
   * V22 B: the feed box's stocks (daily_feed_bag_stock.flock_group). Yash farm: one box for the whole page ("ALL", typed
   * on the screen as before: empty here). Anil farm: four separate stocks, each with opening + new − used = closing (F mill,
   * S shed); the screen starts a day with one card per stock.
   */
  feedStocks: string[];
  /**
   * V22b: how the register ties the egg ledgers to the flock rows (so a farm is never flagged just because its register is
   * laid out differently). On both farms each flock row has ONE egg figure, the flock's total for the day
   * (daily_production.eggs_total), and a flock's eggs go to the ledger of the page it is written on: right page = big-egg
   * ledger, left page = small-egg ledger.
   *  "page" (Yash farm): which flocks are on which page is fixed (right page = main flocks, left page = young flocks), so
   *    each ledger is checked against its own page's rows, and the totals written at the bottom of each page are checked
   *    against the rows.
   *  "farm" (Anil farm): a flock can move between the pages (BAB-IV: left page until 1 Dec 2026, right page from 2 Dec), so
   *    the ledgers are checked together: the sum of all the day's flock totals = big ledger production + small ledger
   *    production. Egg stock is the farm's (both ledgers against all flocks), and the page totals the supervisor writes are
   *    not checked: the rows are added up instead. (V22c: corrected. V22b wrongly said each row carries "eggs I" for the big
   *    ledger and "eggs II" for the small one; the app never split a row's eggs, only the words were wrong.)
   */
  eggLedgers: "page" | "farm";
  /**
   * V23 B1: whose chick vaccination plan (vaccination_schedule_template, migration 0051: the owner's day-by-day plan, day 1 =
   * the day the chicks arrive) this farm's chick batches follow. The database has ONE plan, written for Yash farm; Anil farm's
   * chicks follow the same plan (nothing is copied or invented). If Anil farm ever gets its own plan rows, set its own code here.
   */
  vaccinePlanFrom: FarmCode;
}

export const FARMS: Record<FarmCode, FarmInfo> = {
  YPF: { code: "YPF", name: "Yash Poultry Farm", short: "Yash farm", colour: "#1d6f42", hindi: "यश फ़ार्म", localSaleMaxEggs: 150, saleRule: "category", farmfreshBuyers: [], localSaleType: "other", feedStocks: [], eggLedgers: "page", vaccinePlanFrom: "YPF" },
  APF: { code: "APF", name: "Anil Poultry Farm", short: "Anil farm", colour: "#1f5a96", hindi: "अनिल फ़ार्म", localSaleMaxEggs: 15000, saleRule: "size", farmfreshBuyers: ["Javed"], localSaleType: "local", feedStocks: [...FEED_STOCKS], eggLedgers: "farm", vaccinePlanFrom: "YPF" },
};
export const BOTH_INFO = { short: "Both", name: "Both farms", colour: "#4a5563" };

/** The two farms are next door: one weather record (kept under Yash farm, as before V22) serves both. */
export const WEATHER_FARM: FarmCode = "YPF";

/** The farm cookie's name and the words shown when a screen needs one farm. */
export const FARM_COOKIE = "farm";
export const CHOOSE_FARM_FIRST = "Choose Yash farm or Anil farm first";

export function isFarmCode(v: unknown): v is FarmCode {
  return v === "YPF" || v === "APF";
}

/** The cookie's value → a choice. Anything unknown (or no cookie) is Yash farm, as the app was before V22. */
export function parseFarmChoice(v: string | null | undefined): FarmChoice {
  if (v === "ALL") return "ALL";
  return isFarmCode(v) ? v : DEFAULT_FARM;
}

export function farmShort(code: FarmCode): string {
  return FARMS[code].short;
}
export function farmName(code: FarmCode): string {
  return FARMS[code].name;
}
export function choiceShort(choice: FarmChoice): string {
  return choice === "ALL" ? BOTH_INFO.name : FARMS[choice].short;
}
export function choiceColour(choice: FarmChoice): string {
  return choice === "ALL" ? BOTH_INFO.colour : FARMS[choice].colour;
}
/** "yash" / "anil": the start of a downloaded file's name. */
export function farmSlug(code: FarmCode): string {
  return FARMS[code].short.split(" ")[0].toLowerCase();
}
export function otherFarm(code: FarmCode): FarmCode {
  return code === "YPF" ? "APF" : "YPF";
}
/** The farms a choice covers, in the order they are shown (Yash first). */
export function farmsOf(choice: FarmChoice): FarmCode[] {
  return choice === "ALL" ? [...FARM_CODES] : [choice];
}
/** "Anil farm: saved." — every write names the farm it went to. */
export function forFarm(code: FarmCode, message: string): string {
  return `${FARMS[code].short}: ${message}`;
}
