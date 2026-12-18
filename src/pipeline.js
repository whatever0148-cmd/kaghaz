// Runs the agents in order and keeps a trace of what each one did.
import { readAd } from "./scout.js";
import { readDocument } from "./reader.js";
import { check } from "./checker.js";
import { verify } from "./verifier.js";
import { plan } from "./planner.js";

/**
 * :param input: {adText, documents: [{id, text, type?}], today: "YYYY-MM-DD", extraRules?, extraFlags?}.
 *   extraRules are ad rules a model found; flags built on them still need their line in the ad.
 *   extraFlags are flags a model suggested; they go through the Verifier like the rest.
 * :return: {ok, ad, docs, flags, dropped, plan, trace} or {ok: false, reason}.
 */
export function runPipeline(input) {
  const trace = [];
  if (!input || typeof input.adText !== "string") return { ok: false, reason: "Add the ad first." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.today || "")) return { ok: false, reason: "today must be YYYY-MM-DD." };
  const ad = readAd(input.adText);
  if (!ad.ok) return ad;
  ad.text = input.adText;
  for (const r of input.extraRules || []) if (!ad.rules.some((x) => x.kind === r.kind)) ad.rules.push(r);
  trace.push({ agent: "Scout", did: `Read ${ad.rules.length} rules from the ad`, out: ad.rules.map((r) => r.kind) });
  const docs = [];
  for (const [i, d] of (input.documents || []).entries()) {
    const r = readDocument(d.text, d.type);
    if (!r.ok) { trace.push({ agent: "Reader", did: `Could not read document ${i + 1}`, out: [] }); continue; }
    docs.push({ id: d.id || `doc${i + 1}`, ...r });
  }
  trace.push({ agent: "Reader", did: `Read ${docs.length} documents`, out: docs.map((d) => `${d.type}: ${Object.keys(d.fields).join(", ")}`) });
  const raw = [...check(ad, docs, input.today), ...(input.extraFlags || [])];
  trace.push({ agent: "Checker", did: `Raised ${raw.length} flags`, out: raw.map((f) => f.kind) });
  const v = verify(raw, ad, docs);
  trace.push({ agent: "Verifier", did: `Kept ${v.kept.length}, dropped ${v.dropped.length} without evidence`, out: v.dropped.map((d) => d.why) });
  const p = plan(v.kept, ad, input.today);
  trace.push({ agent: "Planner", did: `Wrote ${p.steps.length} steps`, out: [] });
  return { ok: true, ad, docs, flags: v.kept, dropped: v.dropped, plan: p, trace };
}
