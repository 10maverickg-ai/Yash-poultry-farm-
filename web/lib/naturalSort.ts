// Natural/numeric ordering for flock display labels — "BAB-2" before
// "BAB-10", not after, the way plain string ordering puts it. Single
// source of truth for "what order do flocks sort in" so the Production
// entry screen, Flocks screen, Records screen, Feed Bags screens, the
// "Choose a flock" dropdown, and the upload result all agree, and a newly
// added flock (any label, any number) sorts correctly with no code changes.
//
// Comparison happens in JS, not SQL — every call site already has the rows
// in hand (these are small per-farm lists, never paginated), so one shared
// comparator here is simpler and easier to keep in sync than repeating a
// numeric-suffix SQL expression in every query.
//
// V22: Anil farm writes its flocks in Roman numerals (BAB-I … BAB-IV). A Roman number at the end of a label sorts by its
// value (BAB-IV before BAB-IX, BAB-IX before BAB-X), the label itself is never changed.
const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function romanValue(s: string): number | null {
  if (!/^(?=[IVXLC])(C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]];
    const next = ROMAN[s[i + 1]] ?? 0;
    total += v < next ? -v : v;
  }
  return total;
}
/** "BAB-IV" → "BAB-4" (for ordering only); anything else as it is. */
export function sortKey(label: string): string {
  const m = /^(.*[-\s])([IVXLC]+)(\b.*)?$/.exec(label);
  if (!m) return label;
  const v = romanValue(m[2]);
  return v == null ? label : `${m[1]}${v}${m[3] ?? ""}`;
}
export function compareLabels(a: string, b: string): number {
  return sortKey(a).localeCompare(sortKey(b), undefined, { numeric: true, sensitivity: "base" }) || a.localeCompare(b);
}

// Sorts a copy of `items` by a label derived from each item. Use this when
// natural label order is the only thing that matters for the list.
export function sortByLabel<T>(items: T[], labelOf: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareLabels(labelOf(a), labelOf(b)));
}
