import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compareNames, readDate, readAmount, ageOn } from "../src/text.js";
import { readAd } from "../src/scout.js";
import { readDocument, maskId } from "../src/reader.js";
import { check } from "../src/checker.js";
import { verify } from "../src/verifier.js";
import { runPipeline } from "../src/pipeline.js";
import { modelScout, modelExplain } from "../src/llm.js";

const data = JSON.parse(fs.readFileSync(new URL("../data/cases.json", import.meta.url)));
const ad1 = data.ads[0].text;

test("names: same, photo slip, initial, different", () => {
  assert.equal(compareNames("Ayesha  Noor", "ayesha noor"), "same");
  assert.equal(compareNames("Muhammad Iqbal", "Muhammad Igbal"), "reading");
  assert.equal(compareNames("M. Iqbal", "Muhammad Iqbal"), "short");
  assert.equal(compareNames("Ahmad Khan", "Ahmed Khan"), "different");
  assert.equal(compareNames("Ayesha Noor", "Aisha Noor"), "different");
});

test("dates, amounts and age", () => {
  assert.equal(readDate("Date of Birth: 14-03-2007"), "2007-03-14");
  assert.equal(readDate("Closing date: March 10, 2027"), "2027-03-10");
  assert.equal(readDate("31-02-2027"), null);
  assert.equal(readAmount("Rs. 45,000"), 45000);
  assert.equal(ageOn("2004-02-01", "2027-01-31"), 22);
  assert.equal(ageOn("2004-01-31", "2027-01-31"), 23);
});

test("Scout reads every rule of all three ad styles, each with its line", () => {
  const want = [
    ["minInterPercent", 60], ["maxMonthlyIncome", 50000], ["domicile", ["punjab"]], ["maxAge", 22], ["deadline", "2027-01-15"],
  ];
  const a = readAd(ad1);
  for (const [k, v] of want) assert.deepEqual(a.rules.find((r) => r.kind === k).value, v, k);
  assert.deepEqual(a.rules.find((r) => r.kind === "requiredDocs").value.sort(), ["domicile", "id", "income", "inter", "matric"]);
  const b = readAd(data.ads[1].text);
  assert.equal(b.rules.find((r) => r.kind === "minInterPercent").value, 70);
  assert.equal(b.rules.find((r) => r.kind === "maxMonthlyIncome").value, 60000);
  assert.deepEqual(b.rules.find((r) => r.kind === "domicile").value, ["sindh"]);
  assert.equal(b.rules.find((r) => r.kind === "deadline").value, "2027-02-28");
  const c = readAd(data.ads[2].text);
  assert.equal(c.rules.find((r) => r.kind === "maxMonthlyIncome").value, 75000, "a yearly limit becomes monthly");
  assert.equal(c.rules.some((r) => r.kind === "domicile"), false);
  for (const ad of [a, b, c]) for (const r of ad.rules) assert.ok(r.line.split(" / ").every((l) => ad1.includes(l) || data.ads.some((x) => x.text.includes(l))));
  assert.equal(readAd("hi").ok, false);
});

test("Reader finds fields and never keeps an ID number", () => {
  const d = readDocument("SAMPLE IDENTITY CARD\nName: Sana Khan\nFather Name: Tariq Khan\nDate of Birth: 02-05-2007\nIdentity No: 35202-1234567-1\nNumber 3520212345671");
  assert.equal(d.type, "id");
  assert.equal(d.fields.name.value, "Sana Khan");
  assert.equal(d.fields.fatherName.value, "Tariq Khan");
  assert.equal(d.fields.dob.value, "2007-05-02");
  assert.doesNotMatch(JSON.stringify(d), /35202|1234567|3520212345671/);
  assert.equal(maskId("35202 - 1234567 - 1"), "XXXXX-XXXXXXX-X");
  const inter = readDocument("SAMPLE BOARD OF INTERMEDIATE EDUCATION\nHigher Secondary School Certificate (Intermediate) 2024\nName of Candidate: Sana Khan\nMarks Obtained: 640 / 1100");
  assert.equal(inter.type, "inter");
  assert.equal(inter.fields.marks.value.percent, 58.18);
  const dom = readDocument("SAMPLE DOMICILE CERTIFICATE\nName: Sana Khan\nSon/Daughter of: Tariq Khan\nProvince: Punjab");
  assert.equal(dom.fields.fatherName.value, "Tariq Khan");
});

test("Checker raises the seeded problems on typed text", () => {
  for (const c of data.cases) {
    const ad = readAd(data.ads.find((a) => a.id === c.ad).text);
    const docs = c.documents.map((d) => ({ id: d.id, ...readDocument(d.text) }));
    const flags = check(ad, docs, data.today).filter((f) => f.kind !== "deadline");
    for (const t of c.truth) assert.ok(flags.some((f) => f.kind === t.kind && f.severity !== "low"), `${c.id} ${t.kind}`);
    if (!c.truth.length) assert.equal(flags.filter((f) => f.severity === "high").length, 0, `${c.id} should be clean`);
  }
});

test("Verifier drops flags whose evidence isn't really there", () => {
  const ad = { text: ad1 };
  const docs = [{ id: "inter", lines: ["Name of Candidate: Sana Khan"] }, { id: "id", lines: ["Name: Sana Kahn"] }];
  const good = { id: "g", kind: "name_mismatch", evidence: [{ doc: "id", line: "Name: Sana Kahn" }, { doc: "inter", line: "Name of Candidate: Sana Khan" }] };
  const invented = { id: "x", kind: "income_over", evidence: [{ doc: "ad", line: "Income must be under Rs 10,000." }] };
  const oneDoc = { id: "y", kind: "name_mismatch", evidence: [{ doc: "id", line: "Name: Sana Kahn" }] };
  const noAd = { id: "z", kind: "marks_below", evidence: [{ doc: "inter", line: "Name of Candidate: Sana Khan" }] };
  const r = verify([good, invented, oneDoc, noAd, { id: "e", kind: "dob_mismatch" }], ad, docs);
  assert.deepEqual(r.kept.map((f) => f.id), ["g"]);
  assert.equal(r.dropped.length, 4);
});

test("pipeline traces all five agents and plans the fix first", () => {
  const c = data.cases.find((x) => x.truth.some((t) => t.kind === "name_mismatch"));
  const r = runPipeline({ adText: data.ads.find((a) => a.id === c.ad).text, documents: c.documents.map((d) => ({ id: d.id, text: d.text })), today: data.today });
  assert.deepEqual(r.trace.map((t) => t.agent), ["Scout", "Reader", "Checker", "Verifier", "Planner"]);
  assert.equal(r.plan.ready, false);
  assert.equal(r.plan.steps[0].severity, "high");
  assert.equal(runPipeline({ adText: ad1, documents: [], today: "today" }).ok, false);
});

test("a model's flag with a made-up ad line is dropped", () => {
  const c = data.cases.find((x) => !x.truth.length);
  const fake = { id: "m1", kind: "income_over", severity: "high", title: "x", detail: "x", evidence: [{ doc: "ad", line: "Income below Rs 1 only." }, { doc: "income", line: "whatever" }] };
  const r = runPipeline({ adText: data.ads.find((a) => a.id === c.ad).text, documents: c.documents.map((d) => ({ id: d.id, text: d.text })), today: data.today, extraFlags: [fake] });
  assert.equal(r.flags.some((f) => f.id === "m1"), false);
  assert.equal(r.dropped[0].flag.id, "m1");
});

const fakeFetch = (content) => async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) });
const settings = { baseUrl: "https://x.test/v1", apiKey: "k", model: "m" };

test("model Scout keeps only rules whose line is in the ad", async () => {
  const ad = "SAMPLE Award\nStudents must be under 25 years of age.\nApply soon.";
  const r = await modelScout(ad, [], settings, fakeFetch(JSON.stringify({ rules: [
    { kind: "maxAge", value: 24, line: "Students must be under 25 years of age." },
    { kind: "maxMonthlyIncome", value: 1000, line: "Income under Rs 1,000." },
    { kind: "hack", value: 1, line: "Apply soon." },
  ] })));
  assert.equal(r.ok, true);
  assert.deepEqual(r.rules.map((x) => x.kind), ["maxAge"]);
  assert.equal(r.rejected.length, 1);
  assert.equal((await modelScout(ad, [], settings, fakeFetch("not json"))).ok, false);
  assert.equal((await modelScout(ad, [], {}, fakeFetch("{}"))).ok, false);
});

test("model explanation gets flags and steps only", async () => {
  let sent;
  const f = async (url, init) => { sent = init.body; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "ok" } }] }) }; };
  const c = data.cases[0];
  const res = runPipeline({ adText: data.ads.find((a) => a.id === c.ad).text, documents: c.documents.map((d) => ({ id: d.id, text: d.text })), today: data.today });
  const r = await modelExplain(res, "Urdu", settings, f);
  assert.equal(r.text, "ok");
  assert.doesNotMatch(sent, /XXXXX|Identity No|Roll No/);
});

test("scout reads real PEEF-style lines, and a degree minimum is not taken as inter", () => {
  const ad = [
    "Punjab domicile",
    "Secured at least 60% marks or a minimum CGPA 2.5 in BA/ BSc/ BCOM/ BS/ BBA etc. in annual examination held in last three years in Punjab.",
    "Declared monthly income of parents (from all sources) is equal to or less than PKR. 40,000/-",
    "Secured at least 60% marks in last degree final exams.",
    "Monthly household income of families of the selected student is not more than Rs.30,000.",
  ].join("\n");
  const r = readAd(ad);
  const kinds = r.rules.map((x) => x.kind);
  assert.ok(kinds.includes("domicile"));
  assert.ok(kinds.includes("minDegreePercent"));
  assert.ok(!kinds.includes("minInterPercent"));
  assert.equal(r.rules.find((x) => x.kind === "maxMonthlyIncome").value, 40000);
  const res = runPipeline({ adText: ad, today: "2027-01-01", documents: [] });
  assert.ok(res.flags.some((f) => f.kind === "check_yourself"));
});

test("an exemption line in the ad is shown with the flag it touches", () => {
  const ad = "SAMPLE scholarship\nDeclared monthly income of parents (from all sources) is equal to or less than PKR. 40,000/-\nChildren of Government employees in BPS 1-4 are exempted from the condition of income, if salary is only source of income.";
  const doc = "SAMPLE INCOME CERTIFICATE\nName of Applicant: Sara Khan\nMonthly Family Income: Rs. 45,000";
  const r = runPipeline({ adText: ad, today: "2027-01-01", documents: [{ id: "doc1", text: doc }] });
  const f = r.flags.find((x) => x.kind === "income_over");
  assert.ok(f, "income flag kept");
  assert.match(f.detail, /exempt/);
  assert.equal(f.evidence.filter((e) => e.doc === "ad").length, 2);
});
