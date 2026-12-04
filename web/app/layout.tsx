import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { choiceColour, choiceShort, FARMS } from "@/lib/farm";
import { getFarmChoice } from "@/lib/farmRequest";
import { MainNav } from "@/components/MainNav";
import { StackTables } from "@/components/StackTables";
import { FarmSwitch } from "@/components/FarmSwitch";
import "./globals.css";

// the browser tab names the farm too ("Flocks — Anil farm")
export async function generateMetadata(): Promise<Metadata> {
  const name = choiceShort(await getFarmChoice());
  return { title: { default: name, template: `%s — ${name}` }, description: "Register entry and records for Yash Poultry Farm and Anil Poultry Farm" };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // V22: which farm this request shows (the "farm" cookie, read per request). The header and the strip carry its colour and name.
  const choice = await getFarmChoice();
  const colour = choiceColour(choice);
  const title = choice === "ALL" ? "Both farms" : FARMS[choice].name;
  return (
    <html lang="en">
      <body data-farm={choice}>
        <a href="#main" className="skip-link">Skip to the page</a>
        <header className="site-header" style={{ background: colour }}>
          <div className="site-header-top">
            <Link href="/" className="brand">
              {title}
            </Link>
            <Suspense fallback={null}><FarmSwitch choice={choice} /></Suspense>
          </div>
          <Suspense fallback={null}><MainNav position="top" /></Suspense>
        </header>
        <div className="farm-strip" style={{ background: colour }} aria-hidden="true">
          {choice === "ALL" ? "Both farms: totals only" : choiceShort(choice)}
        </div>
        <main id="main" tabIndex={-1}>{children}</main>
        <StackTables />
        <Suspense fallback={null}><MainNav position="bottom" /></Suspense>
      </body>
    </html>
  );
}
