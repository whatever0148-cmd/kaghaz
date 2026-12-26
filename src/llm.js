// Optional model help, with the visitor's own key on any OpenAI-compatible API.
// The model can suggest ad rules and explain the result. It can't add a flag that the Verifier
// can't trace to a real line, and it never sees the document photos.

const KINDS = ["deadline", "maxMonthlyIncome", "minInterPercent", "minMatricPercent", "maxAge", "domicile", "requiredDocs"];

/** A model's rule is used only when its value has the form the Checker works with. */
function validValue(kind, v) {
  if (kind === "deadline") return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  if (kind === "domicile" || kind === "requiredDocs") return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

async function chat(settings, messages, fetchFn) {
  const { baseUrl, apiKey, model } = settings || {};
  if (!baseUrl || !apiKey || !model) return { ok: false, reason: "Add an API address, key and model in Settings." };
  let res;
  try {
    res = await fetchFn(baseUrl.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0 }),
      signal: AbortSignal.timeout(60000),
    });
  } catch { return { ok: false, reason: "Could not reach the model." }; }
  if (!res.ok) return { ok: false, reason: res.status === 401 || res.status === 403 ? "The model refused the key." : res.status === 429 ? "The model is busy or its free limit is used up. Try again in a minute." : `The model answered with error ${res.status}.` };
  let data;
  try { data = await res.json(); } catch { return { ok: false, reason: "The model's answer could not be read." }; }
  const text = data?.choices?.[0]?.message?.content;
  return typeof text === "string" ? { ok: true, text } : { ok: false, reason: "The model sent an empty answer." };
}

/**
 * Ask the model for ad rules the Scout missed. Each must quote its line exactly; rules whose line
 * is not in the ad are thrown away here, and again by the Verifier later.
 *
 * :return: {ok, rules, rejected}.
 */
export async function modelScout(adText, known, settings, fetchFn = globalThis.fetch) {
  const prompt = `Read this scholarship or admission ad. Return only JSON: {"rules":[{"kind":..., "value":..., "line":...}]}.
kind is one of ${KINDS.join(", ")}. value: deadline as YYYY-MM-DD; maxMonthlyIncome as rupees a month (divide a yearly figure by 12); percents as numbers; maxAge as a number; domicile as a list of lower-case provinces; requiredDocs as a list from matric, inter, id, domicile, income, photo.
line must be one line copied exactly from the ad. Leave out anything the ad doesn't say. Already found: ${known.join(", ") || "none"}.

AD:
${adText}`;
  const r = await chat(settings, [{ role: "user", content: prompt }], fetchFn);
  if (!r.ok) return r;
  let parsed;
  try { parsed = JSON.parse(r.text.replace(/^```(?:json)?|```$/gm, "").trim()); } catch { return { ok: false, reason: "The model's answer was not JSON." }; }
  const lines = new Set(adText.split(/\r?\n/).map((l) => l.trim()));
  const rules = [], rejected = [];
  for (const x of Array.isArray(parsed?.rules) ? parsed.rules : []) {
    if (!KINDS.includes(x?.kind) || known.includes(x.kind)) continue;
    if (!lines.has(String(x.line || "").trim())) { rejected.push({ ...x, why: "line not in the ad" }); continue; }
    if (!validValue(x.kind, x.value)) { rejected.push({ ...x, why: "value in the wrong form" }); continue; }
    rules.push({ kind: x.kind, value: x.value, line: String(x.line).trim(), byModel: true });
  }
  return { ok: true, rules, rejected };
}

/**
 * Explain the checked result in plain words in a chosen language. Only the flags and steps are
 * sent, with masked lines; no photos, no ID numbers.
 */
export async function modelExplain(result, language, settings, fetchFn = globalThis.fetch) {
  const brief = {
    summary: result.plan.summary,
    flags: result.flags.map((f) => ({ severity: f.severity, title: f.title, detail: f.detail })),
    steps: result.plan.steps.map((s) => s.text),
  };
  const r = await chat(settings, [
    { role: "system", content: "You explain a scholarship application check to a Pakistani student in short, kind, plain sentences. Use only the facts given. Don't add rules, numbers or offices that are not in them. Don't promise the outcome." },
    { role: "user", content: `Explain this in ${language}:\n${JSON.stringify(brief)}` },
  ], fetchFn);
  return r;
}
