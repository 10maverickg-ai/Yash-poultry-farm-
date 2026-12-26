// V24: small shared pieces of the Analytics board: the tone chip (icon + word, never colour alone), a sentence with its
// first number in bold, and a 14-day line chart with one or two lines and the board day marked (inline SVG, no library).
import { TONE_WORD, type Tone } from "@/lib/analytics/meaning";
import { n0 } from "@/lib/format";

export function ToneChip({ tone, small }: { tone: Tone; small?: boolean }) {
  const t = TONE_WORD[tone];
  return (
    <span className={`an-pill tone-pill tone-${tone}${small ? " tone-small" : ""}`}>
      <span aria-hidden="true">{t.icon}</span> {t.word}
    </span>
  );
}

/** "75 eggs per 100 birds. Last week 75.1" → the first number in bold (the rest is plain). */
export function Lead({ text }: { text: string }) {
  const m = /^([^\d₹−-]*)([₹−-]?[\d,.]+)([\s\S]*)$/.exec(text);
  if (!m) return <>{text}</>;
  return <>{m[1]}<b>{m[2]}</b>{m[3]}</>;
}

/** A meaning line: tone chip, the sentence, and (folded behind a ⓘ) what it was compared with. */
export function MeaningLine({ m, label }: { m: { tone: Tone; text: string; why: string }; label?: string }) {
  return (
    <div className={`bd-line bd-${m.tone}`}>
      <ToneChip tone={m.tone} small />
      <div className="bd-line-body">
        {label ? <span className="bd-label">{label}</span> : null}
        <span><Lead text={m.text} /></span>
        {m.why ? (
          <details className="bd-why">
            <summary>Why?</summary>
            <span>{m.why}</span>
          </details>
        ) : null}
      </div>
    </div>
  );
}

export interface TrendLine {
  name: string; // legend
  short: string; // end label ("Main", "Yash")
  values: (number | null)[];
}

const W = 320;
const H = 176;
const L = 42;
const T = 12;
const B = 30;
const COLORS = ["#2a78d6", "#eb6834"]; // passes the colour-blind check; the second line is also dashed with square dots
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
const compact = (v: number) => (Math.abs(v) >= 100000 ? `${+(v / 100000).toFixed(1)}L` : Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(+v.toFixed(2)));

/**
 * One or two lines over the same days (oldest first). The board day (`mark`) gets a dotted line and its date under it.
 * A missing value is a gap, never a 0. The y axis is labelled with its unit; the x axis with day numbers.
 */
export function TrendChart({ title, unit, dates, lines, mark, zero, fmt, meaning }: { title: string; unit: string; dates: string[]; lines: TrendLine[]; mark?: number; zero?: boolean; fmt?: (v: number) => string; meaning: string }) {
  const n = dates.length;
  const all = lines.flatMap((l) => l.values).filter((v): v is number => v != null);
  // big numbers: the axis counts in lakh or in thousands and the caption says so ("2" not "2L": no short forms to decode)
  const top = all.length ? Math.max(...all.map(Math.abs)) : 0;
  const scale = fmt ? null : top >= 100000 ? { by: 100000, word: "in lakh" } : top >= 1000 ? { by: 1000, word: "in thousands" } : null;
  const f = fmt ?? (scale ? (v: number) => String(+(v / scale.by).toFixed(1)) : compact);
  const full = fmt ?? ((v: number) => (scale ? n0(v) : compact(v))); // the words read aloud: the whole number
  if (n === 0 || all.length === 0) {
    return (
      <figure className="pc-fig bd-trend">
        <figcaption className="pc-cap">{title}</figcaption>
        <p className="muted an-tiny">Nothing to draw: not entered for these days.</p>
      </figure>
    );
  }
  const lo0 = Math.min(...all);
  const hi0 = Math.max(...all);
  const lo = zero ? 0 : Math.max(0, lo0 - (hi0 - lo0 || Math.abs(hi0) * 0.05 || 1) * 0.25);
  const hi = zero ? niceMax(hi0) : hi0 + (hi0 - lo0 || Math.abs(hi0) * 0.05 || 1) * 0.25;
  const span = hi - lo || 1;
  // room for the end labels: a name ("Young") on a two-line chart, else the last value
  const R = Math.max(34, 10 + 7 * Math.max(...lines.map((l) => (lines.length > 1 ? l.short.length : 0))));
  const iw = W - L - R;
  const ih = H - T - B;
  const x = (i: number) => L + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => T + ih - ((v - lo) / span) * ih;
  const path = (vs: (number | null)[]) => {
    const out: string[] = [];
    let cur = "";
    vs.forEach((v, i) => {
      if (v == null) { if (cur) out.push(cur); cur = ""; } else cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    if (cur) out.push(cur);
    return out;
  };
  const ticks = [lo, lo + span / 2, hi];
  const day = (d: string) => String(Number(d.slice(8, 10)));
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const every = Math.max(1, Math.ceil(n / 7));
  const ends = lines.map((l) => { for (let i = l.values.length - 1; i >= 0; i--) if (l.values[i] != null) return i; return -1; });
  const endY = lines.map((l, k) => (ends[k] >= 0 ? y(l.values[ends[k]]!) : 0));
  if (lines.length === 2 && ends[0] >= 0 && ends[1] >= 0 && Math.abs(endY[0] - endY[1]) < 12) { if (endY[0] <= endY[1]) { endY[0] -= 6; endY[1] += 6; } else { endY[0] += 6; endY[1] -= 6; } }
  const summary = `${title} (${unit}). ${lines.map((l) => `${l.name}: ${l.values.map((v, i) => (v == null ? `${day(dates[i])} not entered` : `${day(dates[i])} ${full(v)}`)).join(", ")}`).join(". ")}. ${meaning}`;
  return (
    <figure className="pc-fig bd-trend">
      <figcaption className="pc-cap">{title} <span className="muted">({unit}{scale ? `, ${scale.word}` : ""})</span></figcaption>
      {lines.length > 1 && (
        <div className="cmp-legend" aria-hidden="true">
          {lines.map((l, k) => (
            <span key={l.name}>
              <svg width="30" height="10"><line x1="1" x2="29" y1="5" y2="5" stroke={COLORS[k]} strokeWidth="2.5" strokeDasharray={k ? "5 3" : undefined} />{k ? <rect x="12" y="2" width="6" height="6" fill={COLORS[k]} /> : <circle cx="15" cy="5" r="3" fill={COLORS[k]} />}</svg> {l.name}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={summary} className="pc-svg">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="pc-grid" />
            <text x={L - 4} y={y(t) + 3} textAnchor="end" className="pc-tick">{f(t)}</text>
          </g>
        ))}
        {mark != null && mark >= 0 && mark < n && (
          <g>
            <line x1={x(mark)} x2={x(mark)} y1={T} y2={T + ih} stroke="var(--ink)" strokeWidth="1" strokeDasharray="2 3" />
          </g>
        )}
        {lines.map((l, k) => path(l.values).map((d, i) => <path key={`${k}-${i}`} d={d} fill="none" stroke={COLORS[k]} strokeWidth="2" strokeDasharray={k ? "5 3" : undefined} strokeLinejoin="round" strokeLinecap="round" />))}
        {lines.map((l, k) => l.values.map((v, i) => (v == null ? null : k ? (
          <rect key={`d${k}-${i}`} x={x(i) - 2.4} y={y(v) - 2.4} width={4.8} height={4.8} fill={COLORS[k]} stroke="#fff" strokeWidth="0.8" />
        ) : (
          <circle key={`d${k}-${i}`} cx={x(i)} cy={y(v)} r={2.5} fill={COLORS[k]} stroke="#fff" strokeWidth="0.8" />
        ))))}
        {lines.map((l, k) => (ends[k] >= 0 ? <text key={`e${k}`} x={x(ends[k]) + 5} y={endY[k] + 3} className="pc-val">{lines.length > 1 ? l.short : f(l.values[ends[k]]!)}</text> : null))}
        {dates.map((d, i) => (i % every === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < every * 0.6) ? <text key={d} x={x(i)} y={H - 16} textAnchor="middle" className="pc-tick">{day(d)}</text> : null)}
        <text x={L} y={H - 3} className="pc-tick">{mon[Number(dates[0].slice(5, 7)) - 1]}{dates[0].slice(5, 7) !== dates[n - 1].slice(5, 7) ? ` – ${mon[Number(dates[n - 1].slice(5, 7)) - 1]}` : ""}</text>
        {mark != null && mark >= 0 && mark < n && <text x={Math.min(x(mark), W - R - 2)} y={H - 3} textAnchor="end" className="pc-tick">┆ the day shown</text>}
      </svg>
      <p className="an-tiny bd-trend-meaning">{meaning}</p>
    </figure>
  );
}
