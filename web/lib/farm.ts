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
   * Yash farm: 150 eggs (unchanged).
   * V22b: null = the ledger line's own category decides (sale = Farmfresh, local_sale = local); no size rule is applied in
   * code. Anil farm: its sales are already typed in the stored data (up to 15,000 eggs local, above Farmfresh; Javed is
   * Farmfresh, everyone else local), so the app reads what is stored and a typed line keeps the type the person chose.
   */
  localSaleMaxEggs: number | null;
  /**
   * V22b: the egg ledgers whose sale lines become sales rows. Yash farm: both (big and small eggs are sold from their own
   * ledger). Anil farm: the big-egg ledger only, as in its books (its small-egg ledger's lines get no sales row, so saving a
   * rate never creates one for them).
   */
  saleLedgers: ("big" | "small")[];
  /**
   * V22 B: the feed box's stocks (daily_feed_bag_stock.flock_group). Yash farm: one box for the whole page ("ALL", typed
   * on the screen as before: empty here). Anil farm: four separate stocks, each with opening + new − used = closing (F mill,
   * S shed); the screen starts a day with one card per stock.
   */
  feedStocks: string[];
  /**
   * V22b: how the register ties the egg ledgers to the flock rows (so a farm is never flagged just because its register is
   * laid out differently).
   *  "page" (Yash farm): the big-egg ledger takes the eggs of the right page's flocks, the small-egg ledger those of the
   *    left page's (young) flocks; each ledger is checked against its own page's rows, and the totals written at the bottom
   *    of each page are checked against the rows.
   *  "farm" (Anil farm): each flock row carries eggs I and eggs II (big and small), so the two ledgers TOGETHER take the eggs
   *    of every flock row, wherever a flock is written (a flock can move between the pages). The ledgers are checked
   *    together against all the day's flock rows (big laid + small laid = the rows' eggs), egg stock is the farm's (both
   *    ledgers against all flocks), and the page totals the supervisor writes are not checked: the rows are added up instead.
   */
  eggLedgers: "page" | "farm";
}

export const FARMS: Record<FarmCode, FarmInfo> = {
  YPF: { code: "YPF", name: "Yash Poultry Farm", short: "Yash farm", colour: "#1d6f42", hindi: "यश फ़ार्म", localSaleMaxEggs: 150, saleLedgers: ["big", "small"], feedStocks: [], eggLedgers: "page" },
  APF: { code: "APF", name: "Anil Poultry Farm", short: "Anil farm", colour: "#1f5a96", hindi: "अनिल फ़ार्म", localSaleMaxEggs: null, saleLedgers: ["big"], feedStocks: [...FEED_STOCKS], eggLedgers: "farm" },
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
