import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [countText, end, dir] = process.argv.slice(2);
const count = Number(countText);
if (!Number.isInteger(count) || count < 1 || count > 1000 || !end || !dir ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(end) ||
    !(Date.parse(end) > Date.now())) {
  console.error("Usage: node scripts/seminar-invites.mjs <1–1000> <future-ISO-datetime-with-time-zone> <new-private-directory>");
  process.exit(1);
}
const endIso = new Date(end).toISOString();
const codes = new Set();
while (codes.size < count) codes.add(randomBytes(10).toString("hex"));
const sql = [];
const csv = ["number,invite_code"];
for (const code of codes) {
  const hash = createHash("sha256").update(code).digest("hex");
  sql.push(`('${hash}', '${endIso}')`);
  csv.push(`${csv.length},${code.match(/.{4}/g).join("-")}`);
}
process.umask(0o077);
await mkdir(dir, { mode: 0o700 });
await writeFile(join(dir, "participant-codes.csv"), csv.join("\n") + "\n", { flag: "wx", mode: 0o600 });
await writeFile(join(dir, "insert-invites.sql"),
  "insert into unmei_seminar_private.invites (code_hash, redeem_before) values\n" + sql.join(",\n") + ";\n",
  { flag: "wx", mode: 0o600 });
console.log("Created one private participant CSV and one SQL file containing only code hashes.");
