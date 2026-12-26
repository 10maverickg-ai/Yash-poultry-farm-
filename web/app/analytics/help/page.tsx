import Link from "next/link";
import { STOCK_NORMAL_DAYS, TONE_WORD } from "@/lib/analytics/meaning";
import { RANK_WORDS } from "@/lib/analytics/needsYou";
import { HEALTH_RULE } from "@/lib/analytics/engine";
import { REALISTIC_CONFIG } from "@/lib/analytics/realistic";

// V24: "How to read this page": the long paragraph that used to open Analytics, as short lines on its own page.
export const metadata = { title: "How to read Analytics" };

export default function AnalyticsHelp() {
  return (
    <>
      <p><Link href="/analytics">← Back to Analytics</Link></p>
      <h1>How to read Analytics</h1>
      <section className="card">
        <h2 className="bd-h">The order of the page</h2>
        <ol className="an-list">
          <li><b>The answer.</b> One sentence for the farm, and three numbers for each group of birds, each with what it means.</li>
          <li><b>Needs you.</b> What to look at, most important first. Each thing is shown once, even when several checks found it.</li>
          <li><b>Money and stock.</b> Money from eggs sold, the cost, and how many days of eggs are waiting to be sold.</li>
          <li><b>Flocks, worst first.</b> One line per flock. Tap a flock to see its feed and the rest.</li>
          <li><b>The last 14 days.</b> Four small charts. The dotted line is the day shown.</li>
          <li><b>Details.</b> The month table and the other figures. Closed until you open it.</li>
        </ol>
      </section>
      <section className="card">
        <h2 className="bd-h">The three words</h2>
        <ul className="an-list">
          <li><b>{TONE_WORD.ok.icon} {TONE_WORD.ok.word}</b>: normal. Nothing to do.</li>
          <li><b>{TONE_WORD.watch.icon} {TONE_WORD.watch.word}</b>: a little off. Look again tomorrow.</li>
          <li><b>{TONE_WORD.act.icon} {TONE_WORD.act.word}</b>: a person should look today.</li>
        </ul>
        <p className="muted an-tiny">The word and the icon always come with the colour, so you can read it without colours.</p>
      </section>
      <section className="card">
        <h2 className="bd-h">The numbers</h2>
        <ul className="an-list">
          <li><b>Eggs per 100 birds</b> (also called HD %): eggs laid ÷ birds × 100, as an average of the last 7 days.</li>
          <li><b>Our target</b> is learned from this farm&apos;s own good weeks at the same age. The <b>book</b> is the breeder&apos;s number for perfect conditions. <Link href="/analytics/targets">How our target is learned →</Link></li>
          <li>✔ on target means 90% of our target or more. ⚠ means {Math.round(REALISTIC_CONFIG.amberMinRatio * 100)}–90%. ✖ means under {Math.round(REALISTIC_CONFIG.amberMinRatio * 100)}%.</li>
          <li><b>Deaths per 1,000 birds</b>: deaths of the last 7 days for every 1,000 birds. It is compared with this farm&apos;s own normal of the 4 weeks before.</li>
          <li>A flock is called <b>maybe sick</b> when, for {HEALTH_RULE.days} days in a row, deaths are {HEALTH_RULE.deathMultiple} times its usual (and at least {HEALTH_RULE.minExtraDeaths} more) or eggs fall by {HEALTH_RULE.eggFallPct}% or more. The page never names a disease: it says “worth a vet look”.</li>
          <li><b>Egg stock in days</b>: the eggs in the ledger ÷ the eggs laid in a day. Normal is {STOCK_NORMAL_DAYS.from} to {STOCK_NORMAL_DAYS.to} days.</li>
          <li><b>Money per tray</b>: a tray is 30 eggs. Money from eggs sold, against the cost of producing them. It is an <b>estimate</b>.</li>
        </ul>
      </section>
      <section className="card">
        <h2 className="bd-h">What comes first in Needs you</h2>
        <ol className="an-list">
          {([1, 2, 3, 4] as const).map((r) => <li key={r}>{RANK_WORDS[r]}</li>)}
        </ol>
        <p className="muted an-tiny">Five are shown. “Show all” opens the rest. “This was real” and “This was noise” teach the app which alerts help you.</p>
      </section>
      <section className="card">
        <h2 className="bd-h">Missing figures</h2>
        <p>A figure that was not entered says <b>not entered</b>. It is never shown as 0, and never guessed. A flag means a person should look at that figure: it may be read wrong or assumed. <Link href="/flagged">Review flags →</Link></p>
      </section>
      <section className="card">
        <h2 className="bd-h">Both farms</h2>
        <p>Both farms is read-only. To enter or change anything, choose one farm at the top.</p>
        <p>It starts with which farm to look at first, and why. Then one list of what needs you on both farms, each item with its farm&apos;s name.</p>
        <p>The two farms are compared per bird or per egg, so a big farm and a small farm compare fairly. When a comparison is not fair (very different ages, a figure not recorded), a note under the table says so.</p>
        <p>Birds or chicks moved from one farm to the other are a move, not a loss: they leave one farm&apos;s count and join the other&apos;s. <Link href="/changes">What changed →</Link></p>
      </section>
    </>
  );
}
