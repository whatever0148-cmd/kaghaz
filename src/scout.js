// Scout agent: turns a scholarship or admission ad into rules. Every rule keeps the ad line it
// came from, so the Verifier can drop anything the ad doesn't say.
import { readDate, readAmount } from "./text.js";

const PROVINCES = ["punjab", "sindh", "khyber pakhtunkhwa", "kpk", "balochistan", "gilgit-baltistan", "gilgit baltistan", "azad jammu and kashmir", "ajk", "islamabad", "ict"];
const DOC_WORDS = [
  ["matric", /\b(matric|ssc|secondary school certificate)\b/i],
  ["inter", /\b(intermediate|inter|hssc|fsc|f\.sc|ics|i\.com|fa)\b/i],
  ["id", /\b(cnic|b-?form|identity card|id card|form-?b)\b/i],
  ["domicile", /\bdomicile\b/i],
  ["income", /\b(income certificate|salary slip|income proof|proof of income)\b/i],
  ["photo", /\b(photograph|photo)s?\b/i],
];

/**
 * Read an ad.
 *
 * :param text: The ad's text, as typed, pasted or read from a photo.
 * :return: {ok, title, rules: [{kind, value, line, lineNo}], unread: [lines with numbers it could not place]}.
 */
export function readAd(text) {
  if (typeof text !== "string" || text.trim().length < 20) return { ok: false, reason: "Paste the ad's text, or add a clear photo of it." };
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const rules = [];
  const unread = [];
  const add = (kind, value, i) => { if (!rules.some((r) => r.kind === kind)) rules.push({ kind, value, line: lines[i], lineNo: i + 1 }); };
  const title = lines.find((l) => l.length > 3) || "";
  lines.forEach((l, i) => {
    if (!l) return;
    const low = l.toLowerCase();
    let placed = false;
    if (/(last date|deadline|closing date|apply by|submit by|due date)/.test(low)) {
      const d = readDate(l);
      if (d) { add("deadline", d, i); placed = true; }
    }
    if (/(income|earning)/.test(low) && /(not (more|exceed)|less than|up to|upto|below|maximum|max|≤|<=|under)/.test(low)) {
      const a = readAmount(l.slice(low.search(/rs|pkr|\d/)));
      if (a) { add("maxMonthlyIncome", /annual|yearly|per year|a year/.test(low) ? Math.round(a / 12) : a, i); placed = true; }
    }
    const pct = l.match(/(\d{2}(?:\.\d+)?)\s*%/);
    if (pct && /(marks|percent|%|score|grade|cgpa|aggregate)/.test(low)) {
      const v = Number(pct[1]);
      const inter = /\b(intermediate|inter|hssc|fsc|f\.sc|ics|i\.com|fa|f\.a)\b/.test(low);
      if (/(matric|ssc|secondary school)/.test(low) && !inter) add("minMatricPercent", v, i);
      else if (!inter && /\b(ba|bsc|b\.sc|bs|bba|bcom|b\.com|bachelor'?s?|graduation|degree|cgpa|semester)\b/.test(low)) add("minDegreePercent", v, i);
      else add("minInterPercent", v, i);
      placed = true;
    }
    if (/(age|aged|years old)/.test(low)) {
      const a = l.match(/(?:not (?:more|older) than|maximum|max|under|below|up to|upto)\s*(?:of\s*)?(\d{2})/i) || l.match(/(\d{2})\s*years/i);
      if (a) {
        add("maxAge", Number(a[1]), i);
        const on = readDate(l.replace(/^.*?\b(on|as of|as on)\b/i, ""));
        if (on) rules.find((r) => r.kind === "maxAge").on = on;
        placed = true;
      }
    }
    if (/domicile/.test(low)) {
      const found = PROVINCES.filter((p) => new RegExp(`\\b${p}\\b`, "i").test(l));
      if (found.length) { add("domicile", [...new Set(found.map((p) => ({ kpk: "khyber pakhtunkhwa", ict: "islamabad", ajk: "azad jammu and kashmir", "gilgit baltistan": "gilgit-baltistan" }[p] || p)))], i); placed = true; }
    }
    if (/(required documents|documents required|attach|enclose|along with|copies of)/.test(low) || (rules.some((r) => r.kind === "docsHeader") && /^[-•*\d]/.test(l))) {
      const docs = DOC_WORDS.filter(([, re]) => re.test(l)).map(([k]) => k);
      if (docs.length) {
        const prev = rules.find((r) => r.kind === "requiredDocs");
        if (prev) { prev.value = [...new Set([...prev.value, ...docs])]; prev.line += " / " + l; }
        else rules.push({ kind: "requiredDocs", value: docs, line: l, lineNo: i + 1 });
        placed = true;
      } else if (/(required documents|documents required)/.test(low)) {
        rules.push({ kind: "docsHeader", value: true, line: l, lineNo: i + 1 });
        placed = true;
      }
    }
    if (!placed && /\d/.test(l) && /(marks|income|age|date|domicile|%)/i.test(l)) unread.push({ line: l, lineNo: i + 1 });
  });
  return { ok: true, title, rules: rules.filter((r) => r.kind !== "docsHeader"), unread };
}
