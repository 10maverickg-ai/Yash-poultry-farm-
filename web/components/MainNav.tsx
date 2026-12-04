"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// The seven sections of the app. Phones get a fixed bottom bar (big tap
// targets); wider screens get the same links in the header. The second row
// lists the pages inside the active section, so every older page stays
// reachable without a long menu.
export const SECTIONS = [
  { key: "upload", label: "Upload", icon: "📷", href: "/upload", match: ["/upload", "/flagged", "/day/enter"],
    subs: [["/upload", "Upload photos"], ["/day/enter", "Enter a day by hand"], ["/flagged", "Review flags"]] },
  { key: "day", label: "Day", icon: "🥚", href: "/day", match: ["/day", "/production", "/egg-stock", "/feed-bag-stock", "/records", "/export"],
    subs: [["/day", "Day view"], ["/production", "Correct a day"], ["/egg-stock", "Egg ledger"], ["/feed-bag-stock", "Feed bags"], ["/records", "Records"], ["/export", "Excel / backup"]] },
  { key: "sales", label: "Sales", icon: "₹", href: "/sales", match: ["/sales"],
    subs: [["/sales", "Egg & bird sales"], ["/sales/rates", "BAFTA rates"]] },
  { key: "purchases", label: "Buy", icon: "🧾", href: "/purchases", match: ["/purchases", "/feed-stock", "/feed-formulas", "/formulation"],
    subs: [["/purchases", "Purchases & costs"], ["/feed-formulas", "Feed formulas"], ["/feed-stock", "Feed stock"], ["/formulation", "Formulation log"]] },
  { key: "medicines", label: "Meds", icon: "💉", href: "/medicines", match: ["/medicines", "/knowledge"],
    subs: [["/medicines", "Meds"], ["/medicines/booster", "Booster given"], ["/medicines/older", "Older medicine tools"], ["/knowledge", "Knowledge"]] },
  { key: "flocks", label: "Flocks", icon: "🐔", href: "/flocks", match: ["/flocks", "/chick-batches", "/sheds"],
    subs: [["/flocks", "Flocks"], ["/flocks/batches", "Chick batches"], ["/flocks/moulting", "Moulting"], ["/chick-batches", "Chick log"], ["/sheds", "Sheds"]] },
  { key: "analytics", label: "Analytics", icon: "📊", href: "/analytics", match: ["/analytics", "/today", "/import", "/settings"],
    subs: [["/today", "Today"], ["/analytics", "Analytics"], ["/analytics/compare", "Compare flocks"], ["/analytics/targets", "How targets are learned"], ["/analytics/reference", "Farm reference"], ["/import", "Import old registers"], ["/settings", "Settings"]] },
] as const;

function active(path: string, match: readonly string[]) {
  return match.some((m) => path === m || path.startsWith(m + "/"));
}

export function MainNav({ position }: { position: "top" | "bottom" }) {
  const path = usePathname() ?? "/";
  const view = useSearchParams()?.get("view") ?? "";
  const current = SECTIONS.find((s) => active(path, s.match));
  if (position === "bottom") {
    return (
      <nav className="bottom-nav" aria-label="Sections">
        {SECTIONS.map((s) => (
          <Link key={s.key} href={s.href} className={current?.key === s.key ? "on" : ""} aria-current={current?.key === s.key ? "page" : undefined}>
            <span className="bn-icon" aria-hidden="true">{s.icon}</span>
            <span className="bn-label">{s.label}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <>
      <nav className="site-nav top-sections" aria-label="Sections">
        {SECTIONS.map((s) => (
          <Link key={s.key} href={s.href} className={current?.key === s.key ? "on" : ""}>
            {s.label}
          </Link>
        ))}
      </nav>
      {current && current.subs.length > 1 && (
        <SubNavRow label={`${current.label} pages`} path={path}>
          {current.subs.map(([href, label]) => (
            <Link key={href} href={href} className={(() => {
                const [hp, hq] = href.split("?");
                const hv = new URLSearchParams(hq ?? "").get("view") ?? "";
                return path === hp && (hp !== "/analytics" || hv === view) ? "on" : "";
              })()}>
              {label}
            </Link>
          ))}
        </SubNavRow>
      )}
    </>
  );
}

/**
 * V23 A3: the page chips of a section in ONE row that scrolls sideways on a phone. A fade with an arrow at the edge shows
 * that there is more (it goes when the row is scrolled to its end), and the chip of the page you are on is scrolled into view.
 */
function SubNavRow({ label, path, children }: { label: string; path: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const on = nav.querySelector<HTMLElement>("a.on");
    if (on && (on.offsetLeft + on.offsetWidth > nav.clientWidth || nav.scrollLeft > on.offsetLeft)) nav.scrollLeft = Math.max(0, on.offsetLeft - 16);
    const check = () => setMore({ left: nav.scrollLeft > 4, right: nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4 });
    check();
    nav.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      nav.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [path]);
  return (
    <div className={`sub-nav-wrap${more.left ? " more-left" : ""}${more.right ? " more-right" : ""}`}>
      <nav ref={ref} className="sub-nav" aria-label={label}>
        {children}
      </nav>
    </div>
  );
}
