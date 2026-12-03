// V22: fails if any code file outside lib/farm.ts writes a farm code by hand. Every screen, action, loader, alert and script
// takes the farm from the request (lib/farmRequest.ts) or from lib/farm.ts (YASH, ANIL, FARM_CODES, WEATHER_FARM, ...).
//   npx tsx scripts/farm-code-check.mts
// Looks at app/, lib/, components/, scripts/ and the top-level .ts/.mjs files of web/. Database migrations are history
// (they are never edited, only added to) and are not looked at.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { FARM_CODES } from "../lib/farm.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const DIRS = ["app", "lib", "components", "scripts"];
const ALLOWED = new Set(["lib/farm.ts"]);
const CODE = /\.(ts|tsx|mts|mjs|cjs|js)$/;
// the codes are read from lib/farm.ts, so this file holds none of them itself
const PATTERN = new RegExp(`\\b(${FARM_CODES.join("|")})\\b`);

const files: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (CODE.test(name)) files.push(p);
  }
};
for (const d of DIRS) walk(join(ROOT, d));
for (const name of readdirSync(ROOT)) if (CODE.test(name) && statSync(join(ROOT, name)).isFile()) files.push(join(ROOT, name));

let fail = 0;
const ok = (good: boolean, text: string) => {
  console.log(`${good ? "PASS" : "FAIL"}  ${text}`);
  if (!good) fail++;
};

// the pattern itself: it must catch a code in quotes, in SQL and in a comment, and leave longer words alone
const [a, b] = FARM_CODES;
ok(PATTERN.test(`farm_code = '${a}'`) && PATTERN.test(`"${b}"`) && PATTERN.test(`// ${a} only`), "the check finds a farm code in quotes, in SQL and in a comment");
ok(!PATTERN.test(`${a}X ${b}_LONG x${a}`), "the check leaves longer words that only contain the letters alone");

const hits: string[] = [];
for (const f of files) {
  const rel = relative(ROOT, f);
  if (ALLOWED.has(rel)) continue;
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    if (PATTERN.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`);
  });
}
ok(files.length > 100, `looked at ${files.length} code files`);
ok(hits.length === 0, hits.length === 0 ? "no file outside lib/farm.ts has a hard-coded farm code" : `${hits.length} hard-coded farm code(s) outside lib/farm.ts:`);
for (const h of hits) console.log(`      ${h}`);
console.log(fail ? `\n${fail} check(s) failed` : "\nall farm-code checks passed");
process.exit(fail ? 1 : 0);
