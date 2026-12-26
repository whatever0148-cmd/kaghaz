// Reader agent: turns the text read from one document photo into fields. Each field keeps the
// line it came from, so a flag can point at it.
import { findDates, findLevels, findMoney, findProvinces, monthlyIncome, withoutBoards } from "./text.js";

/** Hide anything that looks like a CNIC or B-Form number (13 digits, with or without dashes). */
export function maskId(s) {
  return s.replace(/\b\d{5}\s?-?\s?\d{7}\s?-?\s?\d\b/g, "XXXXX-XXXXXXX-X").replace(/\b\d{13}\b/g, "XXXXXXXXXXXXX");
}

/** What kind of paper a text is, or null. */
function typeOf(text) {
  const t = withoutBoards(text);
  if (/\b(identity card|cnic|nadra|b[\s-]?form|form[\s-]?b|(?:child|family) registration certificate|smart card)\b/i.test(t) && !/\b(domicile|income|marks)\b/i.test(t)) return "id";
  if (/\bdomicile\b/i.test(t)) return "domicile";
  if (/\b(income|salary|earnings?)\b/i.test(t)) return "income";
  const levels = findLevels(t).map((x) => x.level);
  if (levels.includes("inter")) return "inter";
  if (levels.includes("matric")) return "matric";
  return null;
}

// Labels as papers print them. The value runs to the next label or the end of the line.
const LABELS = [
  ["fatherName", /\b(?:father|guardian|parent)(?:\s*\/\s*(?:guardian|husband))?(?:['’`]?s)?(?:\s*\/\s*husband(?:['’`]?s)?)?\s*name\b/i],
  ["fatherName", /\b(?:name of (?:the )?(?:father|guardian)|s\/o|d\/o|w\/o|c\/o|son\s*\/\s*daughter of|(?:son|daughter|wife|ward) of)(?!\w)/i],
  ["fatherName", /^(?:father|guardian)(?:\s*\/\s*(?:father|guardian))?\b(?=\s*[:\-–=])/i],
  ["name", /\bname of (?:the )?(?:candidate|applicant|student|holder|card ?holder|examinee|child|head of (?:the )?family|head of household|person|employee|citizen|bearer|earner)\b/i],
  ["name", /\b(?:candidate|applicant|student|holder|examinee|child|full|employee)(?:['’`]?s)?\s*name\b/i],
  ["name", /^(?:name|candidate|applicant|student|holder|employee)\b(?=\s*[:\-–=.]|\s+[A-Z]|\s*$)/i],
  ["dob", /\b(?:date of birth|birth date|d\.?\s?o\.?\s?b\.?|born(?: on)?)(?!\w)/i],
  ["stop", /\b(?:roll (?:no|number)|registration (?:no|number)|reg\.? no|gender|sex|nationality|religion|address|district|tehsil|province|group|session|year|identity (?:no|number)|cnic(?: no| number)?|b-?form (?:no|number)|id (?:no|number)|date of (?:issue|expiry)|issue date|expiry|marks|grade|board|occupation|profession|designation|department|caste|resident of|r\/o|purpose|school|college|institution|total|obtained|percentage|serial no|certificate no)\b/i],
];

const strip = (v) => v
  .replace(/^[\s:.\-–—=_|]+/, "").replace(/\s+/g, " ").replace(/[\s|_,;:.\-–—=]+$/g, "").trim();

/** Cut a name out of what follows its label. */
function nameFrom(raw) {
  const v = strip(raw.replace(/^[\s:.\-–—=_|]+/, "").split(/\s{3,}|\t/)[0]).replace(/^(?:mr|mrs|ms|mst|miss|master|syed\s(?=mr))\.?\s+/i, "")
    .split(/\s*(?:,|;|\(|\bresident\b|\br\/o\b|\bbearing\b|\bholding\b|\bholder of\b|\bhas\b|\bhave\b|\bis\b|\bwas\b|\bwhose\b|\bwho\b|\bborn\b|\bs\/o\b|\bd\/o\b|\bson of\b|\bdaughter of\b|\bappeared\b|\bpassed\b|\bcaste\b|\bhaving\b|\bworks?\b|\bworking\b|\bearns?\b|\bunder\b|\bof\b|\bcnic\b|\d|\s{3,})/i)[0].trim();
  return /^[\p{L}][\p{L}.'’`\- ]{1,60}$/u.test(v) ? v : "";
}

/** Marks from the whole paper: "850/1100", "850 out of 1100", two separate lines, or a percentage. */
function marksFrom(lines) {
  const share = (obtained, total, line, lineNo) => total >= 100 && obtained > 0 && obtained <= total
    ? { value: { obtained, total, percent: Math.round((obtained / total) * 10000) / 100 }, line, lineNo } : null;
  const PAIR = /(\d{2,4})\s*(?:\/|out\s*of|of)\s*(?:total\s*)?(\d{3,4})(?!\d|\s*[-/])/i;
  const about = lines.map((l, i) => [l, i + 1]).filter(([l]) => /\b(marks|total|obtained|aggregate|secured|result|score|percentage)\b/i.test(l));
  // A grand total beats a subject's own marks.
  for (const [l, no] of [...about].sort((a, b) => Number(/\b(total|obtained|aggregate|secured)\b/i.test(b[0])) - Number(/\b(total|obtained|aggregate|secured)\b/i.test(a[0])))) {
    const m = l.replace(/,(?=\d{3})/g, "").match(PAIR);
    const hit = m && share(Number(m[1]), Number(m[2]), l, no);
    if (hit) return hit;
  }
  let obtained = null, total = null;
  for (const [l, no] of lines.map((l, i) => [l, i + 1]).filter(([l]) => /\b(marks|total|obtained|secured|out of)\b/i.test(l))) {
    const text = l.replace(/,(?=\d{3})/g, "");
    const o = text.match(/(?:(?:marks\s+(?:obtained|secured)|(?:obtained|secured)(?:\s+marks)?))\D{0,12}(\d{2,4})\b/i);
    const t = text.match(/(?:total\s+marks|maximum\s+marks|max\.?\s+marks|marks\s+total|out\s+of|total)(?!\s+(?:marks\s+)?obtained)\D{0,12}(\d{3,4})\b/i);
    if (o && !obtained) obtained = { n: Number(o[1]), l, no };
    if (t && !total) total = { n: Number(t[1]) };
  }
  if (obtained && total) { const hit = share(obtained.n, total.n, obtained.l, obtained.no); if (hit) return hit; }
  for (const [l, no] of [...about, ...lines.map((l, i) => [l, i + 1])]) {
    const m = l.match(/(\d{2}(?:\.\d+)?)\s*(?:%|per\s?cent)/i) || l.match(/percentage\D{0,8}(\d{2}(?:\.\d+)?)/i);
    if (m) return { value: { percent: Number(m[1]) }, line: l, lineNo: no };
  }
  return null;
}

/**
 * Read one document's text.
 *
 * :param text: What the photo reader got, or what the student typed.
 * :param hint: Optional document type chosen by the student.
 * :return: {ok, type, fields: {name: {value, line}}, lines}.
 */
export function readDocument(text, hint) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, reason: "Nothing could be read from this document. Try a clearer, flatter photo." };
  // Mask ID numbers before anything else, so the full number is never kept or shown.
  const lines = text.split(/\r?\n/).map((l) => maskId(l.trim())).filter(Boolean);
  const type = hint || typeOf(lines.slice(0, 4).join("\n")) || typeOf(lines.join("\n")) || "unknown";
  const fields = {};
  const set = (key, value, line, lineNo) => { if (!fields[key] && value !== null && value !== "" && value !== undefined) fields[key] = { value, line, lineNo }; };

  lines.forEach((l, i) => {
    // A photo of a bordered paper often reads the border as "|" or "[" at the start of a line.
    const body = l.replace(/^[|\[\]{}!'"`.,:;_~\s]+/, "").replace(/[.…_]{3,}/g, " : ");
    const certify = body.match(/\b(?:certif(?:y|ied)|state[ds]?|verif(?:y|ied))\s+that\s+(.+)$/i);
    if (certify) {
      // "certify that the monthly income of Mr. X" is about X
      const who = certify[1].replace(/^(?:the\s+)?(?:total\s+|gross\s+|net\s+)?(?:(?:monthly|annual|yearly|family)\s+)*(?:income|salary|earnings?)\s+of\s+/i, "")
        .replace(/^(?:the\s+)?(?:above[- ]named\s+)?(?:candidate|applicant|student|holder|person)(?:\s+named)?[\s,:]+/i, "");
      set("name", nameFrom(who), l, i + 1);
    }
    // "Ali Raza S/O Muhammad Raza" with nothing in front
    if (i && /^(?:s\/o|d\/o|w\/o|(?:son|daughter|wife) of)\s/i.test(body) && !LABELS.some(([, re]) => re.test(lines[i - 1])) && !/\b(card|certificate|government|authority|pakistan|board)\b/i.test(lines[i - 1])) set("name", nameFrom(lines[i - 1]), lines[i - 1], i);
    const plain = !certify && body.match(/^([^:\d]{3,60}?),?\s+(?:s\/o|d\/o|w\/o|(?:son|daughter|wife) of)\s/i);
    if (plain && !LABELS.some(([, re]) => re.test(plain[1]))) set("name", nameFrom(plain[1]), l, i + 1);
    const hits = [];
    const kin = /\((?:father|mother|guardian)\)/i.test(body);      // "Applicant: X (Father)" is not the student
    for (const [key, re] of LABELS) {
      for (const m of body.matchAll(new RegExp(re.source, "gi"))) {
        const end = m.index + m[0].length;
        if (!hits.some((h) => m.index < h.end && end > h.index)) hits.push({ key, index: m.index, end });
      }
    }
    hits.sort((a, b) => a.index - b.index);
    hits.forEach((h, k) => {
      const raw = body.slice(h.end, hits[k + 1]?.index ?? body.length);
      if (h.key === "name" && kin) return;
      if (h.key === "name" || h.key === "fatherName") {
        let value = nameFrom(raw);
        // Some papers print the label on one line and the value on the next.
        if (!value && !strip(raw) && lines[i + 1] && !LABELS.some(([, re]) => re.test(lines[i + 1]))) value = nameFrom(lines[i + 1]);
        set(h.key, value, l, i + 1);
      }
      if (h.key === "dob") set("dob", findDates(raw)[0]?.iso ?? (strip(raw) ? null : findDates(lines[i + 1] ?? "")[0]?.iso), l, i + 1);
    });
    if (/\b(?:identity|cnic|b-?form|id)\s*(?:no|number)?\b/i.test(body) && /X{5}/.test(l)) set("idNumber", "present (masked)", l, i + 1);
    const district = body.match(/\bdistrict\s*[:\-]\s*([A-Za-z .'-]+)/i);
    if (district) set("district", strip(district[1]).toLowerCase(), l, i + 1);
    if (/\bprovince\b/i.test(body)) set("province", findProvinces(body)[0], l, i + 1);
  });

  if (type === "matric" || type === "inter") { const m = marksFrom(lines); if (m) fields.marks = m; }
  if (type === "domicile" && !fields.province) {
    const at = [/\bdomiciled?\b.*\b(?:of|in|from)\b/i, /\bgovernment of\b/i, /./].map((re) => lines.findIndex((l) => re.test(l) && findProvinces(l).length)).find((n) => n >= 0);
    if (at !== undefined) set("province", findProvinces(lines[at])[0], lines[at], at + 1);
  }
  if (type === "income") {
    const about = lines.map((l, i) => [l, i + 1]).filter(([l]) => /\b(income|earn(?:s|ing|ings)?|salary|pay)\b/i.test(l) && findMoney(l).length);
    // The family's total is what an ad's limit is about.
    const best = about.find(([l]) => /\b(total|family|household|all sources|gross)\b/i.test(l)) || about[0];
    if (best) set("income", monthlyIncome(best[0]), best[0], best[1]);
  }
  return { ok: true, type, fields, lines };
}
