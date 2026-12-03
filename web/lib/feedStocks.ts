// V22 B / V22b: separate feed stocks (daily_feed_bag_stock.flock_group). Anil farm's feed box has four stocks, written in
// the register in this order: Layer | New bird | Grower | Chick. Every screen, download and alert lists them in this order
// (the stored values LAYER, NEW_BIRD, GROWER, CHICK never change). They are different feeds, so stock and days left are
// worked out per stock and never added together. No imports: lib/farm.ts and the analytics engine both use this file.

export const FEED_STOCKS = ["LAYER", "NEW_BIRD", "GROWER", "CHICK"] as const;
export const FEED_STOCK_WORDS: Record<string, string> = { LAYER: "Layer", NEW_BIRD: "New bird", GROWER: "Grower", CHICK: "Chick" };
export const isFeedStock = (group: string): boolean => (FEED_STOCKS as readonly string[]).includes(group);
/** "Layer feed" for a stock, "Feed" for a whole-day box. */
export const feedStockWords = (stock: string | null): string => (stock ? `${FEED_STOCK_WORDS[stock] ?? stock} feed` : "Feed");

/** The register's place of a stock (Layer 0 … Chick 3); any other group comes after them, by name. */
export const feedStockRank = (group: string): number => {
  const i = (FEED_STOCKS as readonly string[]).indexOf(group);
  return i < 0 ? FEED_STOCKS.length : i;
};
/** Sorts rows into the register's order: Layer | New bird | Grower | Chick, then any other group by name. */
export function sortByFeedStock<T>(rows: T[], group: (r: T) => string): T[] {
  return [...rows].sort((a, b) => feedStockRank(group(a)) - feedStockRank(group(b)) || group(a).localeCompare(group(b)));
}

/**
 * V22b: which stocks are checked against the flock rows. Layer and New bird feed laying flocks whose register rows carry
 * a feed figure, so the bags those two stocks used (added together) are compared with the feed on the flock rows linked to
 * them (daily_feed_bag_stock_flocks). Grower and Chick are not compared: the grower flock's feed is often left blank on
 * the page, and Chick feed goes to a chick batch, which has no flock row.
 */
export const ROW_CHECKED_STOCKS = ["LAYER", "NEW_BIRD"] as const;
export const isRowCheckedStock = (group: string): boolean => (ROW_CHECKED_STOCKS as readonly string[]).includes(group);
export const NOT_ROW_CHECKED_WORDS = "Grower and Chick feed are not compared with the flock rows (the grower flock's feed is often blank on the page; Chick feed goes to the chick batch).";
