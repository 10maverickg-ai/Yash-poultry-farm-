import { FARMS, type FarmCode } from "@/lib/farm";

// V22: a small coloured label with the farm's name ("Anil farm"), on headings and alerts, so nothing on screen is ever about
// an unnamed farm.
export function FarmTag({ farm }: { farm: FarmCode }) {
  return (
    <span className="farm-tag" style={{ background: FARMS[farm].colour }}>
      {FARMS[farm].short}
    </span>
  );
}
