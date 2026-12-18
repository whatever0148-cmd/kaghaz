// Score Kaghaz on the made-up test set: how many seeded problems it catches, and how many
// serious flags it raises that were not seeded. Modes: text (typed text, no photo reader),
// clean (flat scans), phone (blurred, tilted, darker phone-style photos).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../src/pipeline.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = JSON.parse(fs.readFileSync(path.join(root, "data/cases.json"), "utf8"));
const modes = process.argv.slice(2).length ? process.argv.slice(2) : ["text", "clean", "phone"];

let worker = null;
async function ocr(file) {
  if (!worker) {
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker("eng", 1, { langPath: path.join(root, "node_modules/@tesseract.js-data/eng/4.0.0_best_int"), cacheMethod: "none" });
  }
  const r = await worker.recognize(path.join(root, "data", file));
  return r.data.text;
}

const SERIOUS = new Set(["high", "medium"]);
const results = {};
for (const mode of modes) {
  let caught = 0, seeded = 0, falseAlarms = 0, lowOnly = 0, unread = 0;
  const perKind = {};
  const misses = [];
  for (const c of data.cases) {
    const ad = data.ads.find((a) => a.id === c.ad);
    const documents = [];
    for (const d of c.documents) documents.push({ id: d.id, type: mode === "text" ? undefined : undefined, text: mode === "text" ? d.text : await ocr(mode === "clean" ? d.clean : d.phone) });
    const r = runPipeline({ adText: ad.text, documents, today: data.today });
    const flags = r.flags.filter((f) => f.kind !== "deadline");
    unread += flags.filter((f) => f.kind === "unread").length;
    const used = new Set();
    for (const t of c.truth) {
      seeded++;
      perKind[t.kind] = perKind[t.kind] || { seeded: 0, caught: 0 };
      perKind[t.kind].seeded++;
      const hit = flags.find((f) => f.kind === t.kind && SERIOUS.has(f.severity) && !used.has(f.id) && (t.doc === "id" || f.id.includes(t.doc) || f.kind === "missing_doc" && f.id === `missing-${t.doc}` || ["marks_below", "domicile_outside", "income_over", "age_over"].includes(f.kind)));
      if (hit) { caught++; perKind[t.kind].caught++; used.add(hit.id); }
      else {
        const low = flags.find((f) => f.kind === t.kind && !used.has(f.id));
        if (low) lowOnly++;
        misses.push(`${c.id} ${t.kind} on ${t.doc}${low ? " (shown only as 'may be misread')" : ""}`);
      }
    }
    // Serious flags no seeded problem explains. A mismatch flag may be raised on the "other" document
    // of a seeded pair, so count those as explained.
    for (const f of flags) {
      if (used.has(f.id) || !SERIOUS.has(f.severity)) continue;
      const explained = c.truth.some((t) => t.kind === f.kind);
      if (!explained) falseAlarms++;
    }
  }
  results[mode] = { seeded, caught, catchRate: Math.round((caught / seeded) * 1000) / 10, falseAlarms, shownOnlyAsMisread: lowOnly, unreadFlags: unread, perKind, misses };
  console.log(`${mode}: caught ${caught}/${seeded} (${results[mode].catchRate}%), false alarms ${falseAlarms}, misread-only ${lowOnly}, unread ${unread}`);
}
if (worker) await worker.terminate();
fs.writeFileSync(path.join(root, "eval/results.json"), JSON.stringify({ when: new Date().toISOString().slice(0, 10), cases: data.cases.length, results }, null, 1));
