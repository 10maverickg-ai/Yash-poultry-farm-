import type { ReactNode } from "react";
import { farmShort, type FarmCode } from "@/lib/farm";

// V22 A4: every "saved" message names the farm it was saved to ("Anil farm: Saved.").
export function SavedBanner({ farm, children }: { farm: FarmCode; children: ReactNode }) {
  return (
    <div className="saved-banner">
      <b>{farmShort(farm)}:</b> {children}
    </div>
  );
}
