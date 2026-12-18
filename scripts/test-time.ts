import assert from "assert";
import { displayTime, formatTime, parseTime, toBaganTime } from "../lib/time";

const ok: [string, number, string][] = [
  ["12,98", 1298, "12,98"], ["12.98", 1298, "12,98"], ["9,87", 987, "9,87"], ["2:31,45", 15145, "2:31,45"],
  ["13,00", 1300, "13,00"], ["12,90", 1290, "12,90"], ["1:00,00", 6000, "1:00,00"], ["2:05.10", 12510, "2:05,10"],
];
for (const [inp, cs, shown] of ok) {
  const r = parseTime(inp);
  assert(r.ok && r.cs === cs, `${inp} -> ${cs}`);
  assert.strictEqual(formatTime(cs), shown);
}
for (const bad of ["12,9", "13", "12,987", "abc", "", "2:61,00", "123,45"]) assert(!parseTime(bad).ok, `${bad} harus ditolak`);
for (let cs = 0; cs < 100000; cs++) {
  const r = parseTime(formatTime(cs));
  assert(r.ok && r.cs === cs, `round-trip ${cs}`);
}
assert.strictEqual(toBaganTime("12,98"), "12.98");
assert.strictEqual(toBaganTime("2:31,45"), "2:31.45");
assert.strictEqual(displayTime("8.45"), "8,45");
assert.strictEqual(displayTime("8.4"), "8.4"); // format lain dari Bagan ditampilkan apa adanya
console.log("✓ Tes aturan waktu lolos (12,98 tetap 12,98)");
