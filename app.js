// Kaghaz page. Photos are read here in the browser with Tesseract; only text goes to the agents.
import { runPipeline } from "./src/pipeline.js";
import { maskId } from "./src/reader.js";
import { docName } from "./src/checker.js";
import { modelScout, modelExplain } from "./src/llm.js";

const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.esm.min.js";
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const docs = []; // {id, img, lines: [{text, bbox}], node, textArea, typeSel}
let worker = null;
let lastResult = null;
let modelRules = [];

function busy(text) { $("busy").textContent = text || ""; $("busy").hidden = !text; }
function showError(text) { $("error").textContent = text || ""; $("error").hidden = !text; }

async function ocr(blob) {
  if (!worker) {
    busy("Loading the photo reader (about 10 MB, once)…");
    // The ESM build exports Tesseract as its default export.
    const mod = await import(TESSERACT);
    const createWorker = mod.createWorker || mod.default?.createWorker;
    worker = await createWorker("eng");
  }
  const r = await worker.recognize(blob, {}, { text: true, blocks: true });
  const lines = [];
  for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) lines.push({ text: maskId(l.text.trim()), bbox: l.bbox });
  return { text: maskId(r.data.text), lines };
}

function loadImage(blob) {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(blob); });
}

async function addDocument(blob, name, typeHint) {
  const id = `doc${docs.length + 1}`;
  const node = el("div", undefined, "doc");
  const img = await loadImage(blob);
  img.alt = `Photo ${docs.length + 1}`;
  const right = el("div");
  const typeSel = el("select");
  for (const [v, t] of [["", "Find the type myself"], ["matric", "Matric certificate"], ["inter", "Intermediate certificate"], ["id", "ID card or B-Form"], ["domicile", "Domicile certificate"], ["income", "Income certificate"]]) typeSel.append(Object.assign(el("option", t), { value: v }));
  if (typeHint) typeSel.value = typeHint;
  const textArea = el("textarea"); textArea.rows = 5; textArea.placeholder = "Reading…";
  const lab = el("label", `What was read from ${name}. Correct it if a word is wrong.`); lab.append(textArea);
  right.append(typeSel, lab);
  node.append(img, right);
  $("docs").append(node);
  const d = { id, img, lines: [], node, textArea, typeSel };
  docs.push(d);
  busy(`Reading ${name}…`);
  const r = await ocr(blob);
  d.lines = r.lines;
  textArea.value = r.text.trim();
  busy("");
  return d;
}

function crop(d, line) {
  const hit = d.lines.find((l) => l.text === line);
  if (!hit || /X{5}/.test(line)) return null;
  const { x0, y0, x1, y1 } = hit.bbox;
  const pad = 8;
  const w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const c = el("canvas"); c.width = w; c.height = h;
  c.getContext("2d").drawImage(d.img, Math.max(0, x0 - pad), Math.max(0, y0 - pad), w, h, 0, 0, w, h);
  c.setAttribute("role", "img"); c.setAttribute("aria-label", line);
  return c;
}

function render(r) {
  $("summary").textContent = r.plan.summary;
  const box = $("flags"); box.replaceChildren();
  for (const f of r.flags) {
    const card = el("div", undefined, `flag ${f.severity}`);
    card.append(el("div", f.kind === "unread" ? "Couldn't read" : { high: "Can get you rejected", medium: "Check this", low: "Probably fine", info: "Note" }[f.severity], "sev"), el("h4", f.title), el("p", f.detail));
    const ev = el("div", undefined, "ev");
    for (const e of f.evidence) {
      const fig = el("figure");
      const d = docs.find((x) => x.id === e.doc);
      const c = d && crop(d, e.line);
      fig.append(c || el("blockquote", e.line), el("figcaption", e.doc === "ad" ? "From the ad" + (r.ad.rules.find((x) => x.line === e.line)?.byModel ? " (found by the model)" : "") : `From your ${docName(r.docs.find((x) => x.id === e.doc)?.type).toLowerCase()}`));
      ev.append(fig);
    }
    card.append(ev);
    box.append(card);
  }
  $("steps").replaceChildren(...r.plan.steps.map((s) => el("li", s.text)));
  $("trace").replaceChildren(...r.trace.map((t) => el("li", `${t.agent}: ${t.did}${t.out.length ? ". " + t.out.join("; ") : ""}`)));
  $("result").hidden = false;
  $("explanation").hidden = true;
}

function run() {
  showError("");
  if (!docs.length) return showError("Add at least one document photo.");
  const r = runPipeline({ adText: $("ad-text").value, today: $("today").value, extraRules: modelRules, documents: docs.map((d) => ({ id: d.id, text: d.textArea.value, type: d.typeSel.value || undefined })) });
  if (!r.ok) return showError(r.reason);
  // Edited text has no photo lines for those edits; crops show only where the line still matches.
  lastResult = r;
  render(r);
}

const settings = () => ({ baseUrl: $("s-base").value.trim(), model: $("s-model").value.trim(), apiKey: $("s-key").value.trim() });

async function loadSample() {
  showError("");
  const data = await (await fetch("data/cases.json")).json();
  const c = data.cases.find((x) => x.id === "s05") || data.cases[0];
  $("ad-text").value = data.ads.find((a) => a.id === c.ad).text;
  $("today").value = data.today;
  docs.splice(0); $("docs").replaceChildren(); modelRules = [];
  for (const d of c.documents) await addDocument(await (await fetch("data/" + d.phone)).blob(), `SAMPLE ${docName(d.type).toLowerCase()}`);
  run();
}

function start() {
  $("today").value = new Date().toLocaleDateString("en-CA");      // the visitor's own day, as YYYY-MM-DD
  const saved = JSON.parse(sessionStorage.getItem("kaghaz-settings") || "null");
  if (saved) { $("s-base").value = saved.baseUrl; $("s-model").value = saved.model; $("s-key").value = saved.apiKey; }
  for (const id of ["s-base", "s-model", "s-key"]) $(id).addEventListener("change", () => sessionStorage.setItem("kaghaz-settings", JSON.stringify(settings())));
  $("s-clear").addEventListener("click", () => { $("s-key").value = ""; sessionStorage.removeItem("kaghaz-settings"); });
  $("doc-photos").addEventListener("change", async (e) => {
    for (const f of e.target.files) { try { await addDocument(f, f.name); } catch { showError(`Could not read ${f.name}.`); busy(""); } }
    e.target.value = "";
  });
  $("ad-photo").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    busy("Reading the ad…"); const r = await ocr(f); $("ad-text").value = r.text.trim(); busy(""); e.target.value = "";
  });
  $("sample").addEventListener("click", () => loadSample().catch(() => { busy(""); showError("Could not load the sample."); }));
  $("run").addEventListener("click", run);
  $("explain").addEventListener("click", async () => {
    if (!lastResult) return;
    if (!settings().apiKey) { $("settings").open = true; return showError("Add a key in Settings to get an explanation. The check itself works without one."); }
    busy("Asking the model…");
    const r = await modelExplain(lastResult, $("lang").value, settings());
    busy("");
    if (!r.ok) return showError(r.reason);
    $("explanation").textContent = r.text; $("explanation").hidden = false;
  });
  $("model-scout").addEventListener("click", async () => {
    const known = runPipeline({ adText: $("ad-text").value, today: $("today").value || "2000-01-01", documents: [] });
    if (!known.ok) return showError(known.reason);
    busy("Asking the model about the ad…");
    const r = await modelScout($("ad-text").value, known.ad.rules.map((x) => x.kind), settings());
    busy("");
    if (!r.ok) return showError(r.reason);
    modelRules = r.rules;
    $("model-note").textContent = `The model found ${r.rules.length} more rule${r.rules.length === 1 ? "" : "s"} and ${r.rejected.length} that quoted a line not in the ad, which were thrown away.`;
    if (docs.length) run();
  });
}

start();
