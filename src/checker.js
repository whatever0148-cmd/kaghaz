// Checker agent: deterministic checks across the ad and the documents. No model is involved,
// so the same documents always give the same flags.
import { compareNames, ageOn, daysBetween } from "./text.js";

const DOC_NAMES = { matric: "Matric certificate", inter: "Intermediate certificate", id: "ID card or B-Form", domicile: "Domicile certificate", income: "Income certificate", photo: "Photograph", unknown: "Document" };
export const docName = (t) => DOC_NAMES[t] || DOC_NAMES.unknown;

const ev = (doc, field) => ({ doc: doc.id, docType: doc.type, line: doc.fields[field].line });
const adEv = (rule) => ({ doc: "ad", line: rule.line });

/** Pick the value most documents agree on, preferring the ID card. */
function reference(docs, field) {
  const have = docs.filter((d) => d.fields[field]);
  if (!have.length) return null;
  const id = have.find((d) => d.type === "id");
  if (id) return id;
  const counts = new Map();
  for (const d of have) {
    const k = String(d.fields[field].value).toLowerCase().replace(/[^a-z0-9]/g, "");
    counts.set(k, [...(counts.get(k) || []), d]);
  }
  return [...counts.values()].sort((a, b) => b.length - a.length)[0][0];
}

function compareField(docs, field, label, flags) {
  const ref = reference(docs, field);
  if (!ref) return;
  for (const d of docs) {
    if (d === ref || !d.fields[field]) continue;
    const a = ref.fields[field].value, b = d.fields[field].value;
    if (field === "dob") {
      if (a !== b) flags.push({ id: `dob-${d.id}`, kind: "dob_mismatch", severity: "high", title: `Date of birth differs on the ${docName(d.type)}`, detail: `${docName(ref.type)} says ${a}, ${docName(d.type)} says ${b}.`, evidence: [ev(ref, field), ev(d, field)] });
      continue;
    }
    const c = compareNames(a, b);
    if (c === "same") continue;
    const sev = c === "different" ? "high" : c === "short" ? "medium" : "low";
    const detail = c === "different"
      ? `"${a}" on the ${docName(ref.type)} but "${b}" on the ${docName(d.type)}. Offices often reject applications when the spelling differs.`
      : c === "short"
        ? `"${a}" and "${b}" may be the same name, one with an initial. Some offices want the full name to match.`
        : `"${a}" and "${b}" differ only by letters a photo can misread. Check the paper: if it is spelled the same, this is a reading error.`;
    flags.push({ id: `${field}-${d.id}`, kind: `${field}_mismatch`, severity: sev, title: `${label} ${c === "reading" ? "may be misread" : "differs"} on the ${docName(d.type)}`, detail, evidence: [ev(ref, field), ev(d, field)] });
  }
}

/**
 * Check an application.
 *
 * :param ad: A result from readAd.
 * :param docs: Results from readDocument, each with a unique id.
 * :param today: YYYY-MM-DD.
 * :return: A list of flags. Each has kind, severity (high, medium, low, info), title, detail and evidence.
 */
export function check(ad, docs, today) {
  const flags = [];
  const rule = (k) => ad.rules.find((r) => r.kind === k);
  const byType = (t) => docs.find((d) => d.type === t);

  const req = rule("requiredDocs");
  if (req) {
    for (const t of req.value) {
      if (t === "photo") continue;
      if (!byType(t)) flags.push({ id: `missing-${t}`, kind: "missing_doc", severity: "high", title: `${docName(t)} is missing`, detail: `The ad asks for it and it is not in your documents.`, evidence: [adEv(req)] });
    }
  }

  // Ads often ask for the father's ID card or income certificate too. A paper in the father's name
  // is his, so his name and birth date are not compared with the student's.
  const sameName = (a, b) => ["same", "reading", "short"].includes(compareNames(a, b));
  const fathers = docs.filter((d) => ["matric", "inter"].includes(d.type) && d.fields.fatherName).map((d) => d.fields.fatherName.value);
  const students = docs.filter((d) => ["matric", "inter"].includes(d.type) && d.fields.name).map((d) => d.fields.name.value);
  const mine = docs.filter((d) => {
    const n = d.fields.name?.value;
    return !(["id", "income"].includes(d.type) && n && fathers.some((f) => sameName(f, n)) && !students.some((s) => sameName(s, n)));
  });
  compareField(mine, "name", "Your name", flags);
  compareField(mine, "fatherName", "Father's name", flags);
  compareField(mine, "dob", "Date of birth", flags);
  for (const d of docs) {
    if (d.type === "unknown") flags.push({ id: `type-${d.id}`, kind: "unread", severity: "low", title: "Couldn't tell what one document is", detail: "Pick its type from the list next to the photo, or add a clearer photo.", evidence: d.lines.length ? [{ doc: d.id, docType: d.type, line: d.lines[0] }] : [] });
  }

  for (const [k, t, label] of [["minInterPercent", "inter", "Intermediate"], ["minMatricPercent", "matric", "Matric"]]) {
    const r = rule(k);
    const d = byType(t);
    if (!r || !d) continue;
    if (!d.fields.marks) { flags.push({ id: `marks-unread-${d.id}`, kind: "unread", severity: "low", title: `Couldn't read the marks on the ${docName(t)}`, detail: `The ad asks for at least ${r.value}%. Check the marks yourself or add a clearer photo.`, evidence: [adEv(r)] }); continue; }
    const p = d.fields.marks.value.percent;
    if (p < r.value) flags.push({ id: `marks-${t}`, kind: "marks_below", severity: "high", title: `${label} marks are below the ad's minimum`, detail: `You have ${p}% and the ad asks for at least ${r.value}%.`, evidence: [adEv(r), ev(d, "marks")] });
  }

  // Kaghaz reads matric and inter certificates only, so a degree rule is passed on for the student to check.
  const deg = rule("minDegreePercent");
  if (deg) flags.push({ id: "degree-check", kind: "check_yourself", severity: "low", title: "Check your degree marks yourself", detail: `The ad asks for at least ${deg.value}% in your degree. Kaghaz doesn't read degree transcripts yet.`, evidence: [adEv(deg)] });

  const dom = rule("domicile");
  const dd = byType("domicile");
  if (dom && dd) {
    if (!dd.fields.province) flags.push({ id: "domicile-unread", kind: "unread", severity: "low", title: "Couldn't read the province on the domicile", detail: `The ad asks for domicile of ${dom.value.join(" or ")}.`, evidence: [adEv(dom)] });
    else if (!dom.value.some((p) => dd.fields.province.value.includes(p))) flags.push({ id: "domicile", kind: "domicile_outside", severity: "high", title: "Domicile is not from a province the ad accepts", detail: `Your domicile says ${dd.fields.province.value} and the ad asks for ${dom.value.join(" or ")}.`, evidence: [adEv(dom), ev(dd, "province")] });
  }

  const inc = rule("maxMonthlyIncome");
  const di = byType("income");
  if (inc && di) {
    if (!di.fields.income) flags.push({ id: "income-unread", kind: "unread", severity: "low", title: "Couldn't read the income on the income certificate", detail: `The ad's limit is Rs ${inc.value.toLocaleString("en-US")} a month.`, evidence: [adEv(inc)] });
    else if (di.fields.income.value > inc.value) flags.push({ id: "income", kind: "income_over", severity: "high", title: "Family income is above the ad's limit", detail: `The certificate says Rs ${di.fields.income.value.toLocaleString("en-US")} a month and the limit is Rs ${inc.value.toLocaleString("en-US")}.`, evidence: [adEv(inc), ev(di, "income")] });
  }

  const age = rule("maxAge");
  const dobDoc = reference(mine, "dob");
  if (age && dobDoc) {
    const on = age.on || rule("deadline")?.value || today;
    const a = ageOn(dobDoc.fields.dob.value, on);
    if (a > age.value) flags.push({ id: "age", kind: "age_over", severity: "high", title: "You are over the ad's age limit", detail: `You will be ${a} on ${on} and the limit is ${age.value}.`, evidence: [adEv(age), ev(dobDoc, "dob")] });
  }

  const dl = rule("deadline");
  if (dl) {
    const left = daysBetween(today, dl.value);
    flags.push({ id: "deadline", kind: "deadline", severity: left < 0 ? "high" : left <= 7 ? "medium" : "info", title: left < 0 ? "The last date has passed" : `${left} days left to apply`, detail: `Last date: ${dl.value}.`, daysLeft: left, evidence: [adEv(dl)] });
  }

  // An ad can exempt some students from a rule. Kaghaz can't tell whether the student is one of them,
  // so the exemption line is shown with the flag instead of being dropped.
  const topics = { income_over: /income/i, age_over: /\bage\b/i, marks_below: /marks|percent|%/i, domicile_outside: /domicile|province/i };
  const left = [];
  for (const u of ad.unread || []) {
    if (!/(exempt|relax|waiv)/i.test(u.line)) { left.push(u); continue; }
    for (const f of flags) {
      if (!topics[f.kind] || !topics[f.kind].test(u.line)) continue;
      f.detail += ` The ad also says some students are exempt: "${u.line}" Check whether that is you.`;
      f.evidence.push({ doc: "ad", line: u.line, lineNo: u.lineNo });
    }
  }
  // Say what was not understood, so a missed rule never looks like a passed one.
  if (left.length) flags.push({ id: "ad-unread", kind: "ad_unread", severity: "info", title: `Read ${left.length === 1 ? "this line" : `these ${left.length} lines`} of the ad yourself`, detail: "They look like rules, but Kaghaz could not check them against your papers.", evidence: left.slice(0, 6).map((u) => ({ doc: "ad", line: u.line, lineNo: u.lineNo })) });
  if (!dl) flags.push({ id: "no-deadline", kind: "no_deadline", severity: "info", title: "No last date found in the ad", detail: "Look for it on the ad or the office's website before you plan.", evidence: ad.title ? [{ doc: "ad", line: ad.title }] : [] });
  return flags;
}
