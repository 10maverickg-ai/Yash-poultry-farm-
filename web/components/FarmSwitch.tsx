"use client";

// V22: three big buttons at the top of every screen: Yash farm, Anil farm, Both. The one on is filled with the farm's colour.
// The page underneath is drawn for the farm in the "farm" cookie; when this tab comes back into view after the farm was
// changed in another tab, the page is drawn again, so a form is never sent from a page showing the other farm.
import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { chooseFarm } from "@/app/farm-actions";
import { BOTH_INFO, FARM_CODES, FARM_COOKIE, FARMS, parseFarmChoice, type FarmChoice } from "@/lib/farm";

const OPTIONS: { value: FarmChoice; label: string; colour: string }[] = [
  ...FARM_CODES.map((c) => ({ value: c as FarmChoice, label: FARMS[c].short, colour: FARMS[c].colour })),
  { value: "ALL", label: BOTH_INFO.short, colour: BOTH_INFO.colour },
];

function cookieChoice(): FarmChoice {
  const m = document.cookie.match(new RegExp(`(?:^|; )${FARM_COOKIE}=([^;]*)`));
  return parseFarmChoice(m ? decodeURIComponent(m[1]) : null);
}

export function FarmSwitch({ choice }: { choice: FarmChoice }) {
  const path = usePathname() ?? "/";
  const query = useSearchParams()?.toString() ?? "";
  const router = useRouter();
  const shown = useRef(choice);
  shown.current = choice;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "hidden" && cookieChoice() !== shown.current) router.refresh();
    };
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return (
    <form action={chooseFarm} className="farm-switch" aria-label="Which farm">
      <input type="hidden" name="back" value={query ? `${path}?${query}` : path} />
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="submit"
          name="farm"
          value={o.value}
          className={o.value === choice ? "on" : ""}
          aria-pressed={o.value === choice}
          style={o.value === choice ? { background: "#fff", color: o.colour, borderColor: "#fff" } : undefined}
        >
          {o.label}
        </button>
      ))}
    </form>
  );
}
