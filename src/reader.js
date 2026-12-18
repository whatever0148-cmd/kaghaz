// Reader agent: turns the text read from one document photo into fields. Each field keeps the
// line it came from, so a flag can point at it.
import { readDate, readAmount } from "./text.js";

const TYPES = [
  ["inter", /(higher secondary|\bhssc\b|intermediate)/i],
  ["matric", /(secondary school certificate|\bssc\b|\bmatric)/i],
  ["id", /(identity card|\bcnic\b|b-?form|form-?b|registration certificate)/i],
  ["domicile", /domicile/i],
  ["income", /income/i],
];

const FIELD_PATTERNS = [
  ["fatherName", /^(?:father'?s?|father\s*\/\s*guardian'?s?|guardian'?s?)\s*(?:name)?\s*[:\-]\s*(.+)$/i],
  ["fatherName", /^(?:s\/o|d\/o|w\/o|son of|daughter of|son\s*\/\s*daughter of|wife of)\s*[:\-]?\s*(.+)$/i],
  ["name", /^(?:name(?: of (?:candidate|applicant|student))?|candidate'?s? name|student'?s? name|applicant'?s? name)\s*[:\-]\s*(.+)$/i],
  ["dob", /^(?:date of birth|d\.?o\.?b\.?|born on)\s*[:\-]\s*(.+)$/i],
  ["marks", /^(?:marks obtained|total marks obtained|obtained marks|marks)\s*[:\-]\s*(.+)$/i],
  ["district", /^(?:district|tehsil\s*\/\s*district)\s*[:\-]\s*(.+)$/i],
  ["province", /^(?:province)\s*[:\-]\s*(.+)$/i],
  ["income", /^(?:monthly (?:family |household )?income|family income|income per month|total monthly income)\s*[:\-]\s*(.+)$/i],
  ["idNumber", /^(?:identity (?:no|number)|cnic (?:no|number)|b-?form (?:no|number)|id (?:no|number))\.?\s*[:\-]\s*(.+)$/i],
];

/** Hide anything that looks like a CNIC or B-Form number (13 digits, with or without dashes). */
export function maskId(s) {
  return s.replace(/\b\d{5}\s?-?\s?\d{7}\s?-?\s?\d\b/g, "XXXXX-XXXXXXX-X").replace(/\b\d{13}\b/g, "XXXXXXXXXXXXX");
}

const clean = (v) => v.replace(/\s+/g, " ").replace(/[|_]+$/g, "").trim();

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
  const head = lines.slice(0, 4).join(" ");
  const type = hint || (TYPES.find(([, re]) => re.test(head)) || TYPES.find(([, re]) => re.test(text)) || ["unknown"])[0];
  const fields = {};
  lines.forEach((l, i) => {
    // A photo of a bordered paper often reads the border as "|" or "[" at the start of a line.
    const body = l.replace(/^[|\[\]{}!'"`.,:;_~\s]+/, "");
    for (const [key, re] of FIELD_PATTERNS) {
      const m = body.match(re);
      if (!m || fields[key]) continue;
      const raw = clean(m[1]);
      let value = raw;
      if (key === "dob") value = readDate(raw);
      if (key === "income") value = readAmount(raw);
      if (key === "marks") {
        const mm = raw.replace(/\s/g, "").match(/(\d{2,4})(?:\/|outof|of)(\d{3,4})/i);
        value = mm ? { obtained: Number(mm[1]), total: Number(mm[2]), percent: Math.round((Number(mm[1]) / Number(mm[2])) * 10000) / 100 } : null;
      }
      if (key === "idNumber") value = "present (masked)";
      if (key === "province" || key === "district") value = raw.toLowerCase();
      if (value !== null && value !== "") fields[key] = { value, line: l, lineNo: i + 1 };
      break;
    }
  });
  return { ok: true, type, fields, lines };
}
