import { compareLabels } from "@/lib/naturalSort";
import { FARMS } from "@/lib/farm";
import { SavedBanner } from "@/components/SavedBanner";
import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import { getFeedBagStockDay } from "@/lib/feedBagStock";
import { FeedBagStockForm } from "@/components/FeedBagStockForm";
import { stockRowsCheck, stocksWords, NOT_ROW_CHECKED_WORDS } from "@/lib/feedStocks";

export const dynamic = "force-dynamic";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export const metadata = { title: "Feed bag stock" };

export default async function FeedBagStockPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; saved?: string }>;
}) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/feed-bag-stock" />;
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayISO();
  const day = await getFeedBagStockDay(farm, date);
  // V22b: a farm with separate stocks (Anil farm): Layer + New bird used, together, vs the flock rows linked to them
  const stocks = FARMS[farm].feedStocks;
  const feedOf = new Map(day.activeFlocks.map((f) => [f.flock_internal_id, f.feed_bags]));
  const nameOf = new Map(day.activeFlocks.map((f) => [f.flock_internal_id, f.display_label]));
  const sc = stocks.length
    ? stockRowsCheck(day.groups.map((g) => ({ id: g.id, group: g.flock_group, consumed: g.consumed_bags, flockIds: g.linked_flock_ids })), (id) => feedOf.get(id))
    : null;
  const names = (ids: string[]) => ids.map((id) => nameOf.get(id) ?? "a flock not on this farm's list that day").sort(compareLabels).join(", ");

  return (
    <>
      <h1>Feed Bag Stock</h1>
      <p className="muted">
        Bag-count reconciliation by flock group (as the register shows two
        groups side by side): opening, produced, total, consumed, and where
        unconsumed bags sit — mill (F) or shed (S).
      </p>

      <form method="get" className="card actions-bar" style={{ alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}>
          <span>Date</span>
          <input type="date" name="date" defaultValue={date} />
        </label>
        <button type="submit" className="btn-secondary">
          Load
        </button>
      </form>

      {sp.saved && (
        <SavedBanner farm={farm}>
          Saved. Arithmetic and cross-check mismatches are flagged on the
          group card.
        </SavedBanner>
      )}

      {stocks.length > 0 && day.groups.length > 0 && (
        <section className="card stack" aria-label="Feed used against the flock rows">
          <h2 style={{ margin: 0 }}>Feed used against the flock rows</h2>
          {sc ? (
            <p style={{ margin: 0 }} className={sc.used === sc.rows ? "" : "balance-warn"}>
              {sc.used === sc.rows ? "✓ " : "✗ "}
              {stocksWords(sc.stocks)} feed used: <b>{sc.used}</b> bags. The flock rows that eat {sc.stocks.length > 1 ? "them" : "it"} ({names(sc.flockIds)}) add up to <b>{sc.rows}</b> bags
              {sc.used === sc.rows ? ": they agree." : ` — ${Math.abs(sc.used - sc.rows)} bags apart. Check the flock rows and the feed box; this is flagged on Analytics.`}
              {sc.blankRows.length > 0 && ` No feed is written on ${names(sc.blankRows)}.`}
            </p>
          ) : (
            <p className="muted" style={{ margin: 0 }}>Layer and New bird feed are compared with their flock rows once their “bags fed today” and their flocks are filled in below.</p>
          )}
          <p className="muted an-tiny" style={{ margin: 0 }}>{NOT_ROW_CHECKED_WORDS}</p>
        </section>
      )}

      <FeedBagStockForm key={date} date={date} day={day} stocks={stocks} />
    </>
  );
}
