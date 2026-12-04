"use server";

// V22: the farm switch at the top of every screen. Saves the choice in the "farm" cookie (this browser only: one person's
// choice never changes what anyone else sees) and shows the same screen again for the chosen farm. A page about one record
// (a flock, a sale, a medicine line) goes back to its list, because that record belongs to the farm it was on.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FARM_COOKIE, parseFarmChoice } from "@/lib/farm";

const ONE_RECORD: [RegExp, string][] = [
  [/^\/flocks\/[0-9a-f-]{36}(\/.*)?$/i, "/flocks"],
  [/^\/sales\/\d+(\/.*)?$/, "/sales"],
  [/^\/medicines\/line\/\d+$/, "/medicines/older"],
  [/^\/medicines\/plan\/\d+$/, "/medicines"],
  [/^\/medicines\/list\/\d+$/, "/medicines/list"],
  [/^\/admin\/reader-benchmark\/[^/]+$/, "/admin/reader-benchmark"],
];

/** Where to go after switching: the same screen, or its list when it shows one record. Never another site. */
function afterSwitchPath(raw: string): string {
  const s = typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ? raw : "/today";
  const [path, query] = s.split("?");
  for (const [re, list] of ONE_RECORD) if (re.test(path)) return list;
  return query ? `${path}?${query}` : path;
}

export async function chooseFarm(formData: FormData): Promise<void> {
  const choice = parseFarmChoice(String(formData.get("farm") ?? ""));
  const jar = await cookies();
  jar.set(FARM_COOKIE, choice, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  redirect(afterSwitchPath(String(formData.get("back") ?? "/today")));
}
