// The many ways ads and papers say the same thing. Every line here is made up.
import test from "node:test";
import assert from "node:assert/strict";
import { readAd } from "../src/scout.js";
import { readDocument } from "../src/reader.js";
import { findDates, findProvinces, monthlyIncome } from "../src/text.js";
import { runPipeline } from "../src/pipeline.js";

const rule = (line, kind) => readAd(`Sample scholarship for students\n${line}`).rules.find((r) => r.kind === kind)?.value;

test("ages: the most allowed, never the least", () => {
  for (const [line, age] of [
    ["Age: between 17 and 24 years", 24], ["Under 25 years of age", 24], ["Applicants aged 18 to 25", 25],
    ["Must be at least 18 years and not older than 30 years.", 30], ["Upper age: 30", 30],
    ["Must be at least 18 years old", undefined], ["The percentage is 75% on average", undefined],
  ]) assert.equal(rule(line, "maxAge"), age, line);
});

test("income: lakh, million, k, yearly", () => {
  for (const [line, rupees] of [
    ["Family income should not exceed Rs. 1.2 million per annum", 100000], ["Annual income less than Rs 6 lacs", 50000],
    ["Monthly family income less than PKR 45k", 45000], ["Income up to Rs 50,000 a month for a family of 6 members", 50000],
  ]) assert.equal(rule(line, "maxMonthlyIncome"), rupees, line);
  assert.equal(monthlyIncome("annual income is Rs. 6,00,000/-"), 50000);
});

test("dates: day first, month names, ISO, extended and on the next line", () => {
  for (const s of ["15-01-2027", "15/1/27", "2027-01-15", "15-Jan-2027", "15th of January, 2027", "January 15, 2027"]) assert.equal(findDates(s)[0]?.iso, "2027-01-15", s);
  assert.deepEqual(findDates("31-02-2027"), []);
  assert.equal(rule("Deadline extended from 10-Jan-2027 to 25-Jan-2027", "deadline"), "2027-01-25");
  assert.equal(rule("Closing Date:\n5 February 2027", "deadline"), "2027-02-05");
});

test("marks: two levels in one line, and percentages that are not a minimum", () => {
  assert.equal(rule("At least 65% marks in Matric and 70% in FSc", "minMatricPercent"), 65);
  assert.equal(rule("At least 65% marks in Matric and 70% in FSc", "minInterPercent"), 70);
  assert.equal(rule("The award covers 100% of tuition fee for Intermediate", "minInterPercent"), undefined);
  assert.equal(rule("75% attendance in Intermediate is needed", "minInterPercent"), undefined);
});

test("domicile: short names, and everyone except", () => {
  assert.deepEqual(findProvinces("KPK, AJK and ICT"), ["khyber pakhtunkhwa", "azad jammu and kashmir", "islamabad"]);
  const all = rule("Domicile of any province except Punjab", "domicile");
  assert.ok(!all.includes("punjab") && all.includes("sindh"));
});

test("Reader: labels without colons, sentences, split marks and values on the next line", () => {
  const a = readDocument("SECONDARY SCHOOL CERTIFICATE\nName - Ali Raza\nFather's Name - Muhammad Raza\nDate of Birth 15-Jan-2007\nTotal Marks: 1100\nMarks Obtained: 902");
  assert.deepEqual([a.type, a.fields.name.value, a.fields.fatherName.value, a.fields.dob.value, a.fields.marks.value.percent], ["matric", "Ali Raza", "Muhammad Raza", "2007-01-15", 82]);
  const b = readDocument("HSSC Part II result\nThis is to certify that Sana Tariq D/O Tariq Mehmood Roll No 12345 secured 870 out of 1100 marks");
  assert.deepEqual([b.type, b.fields.name.value, b.fields.fatherName.value, b.fields.marks.value.percent], ["inter", "Sana Tariq", "Tariq Mehmood", 79.09]);
  const c = readDocument("National Identity Card\nName\nSana Tariq\nFather Name\nTariq Mehmood\nDate of Birth\n03.04.2008");
  assert.deepEqual([c.type, c.fields.name.value, c.fields.fatherName.value, c.fields.dob.value], ["id", "Sana Tariq", "Tariq Mehmood", "2008-04-03"]);
});

test("a father's own ID card is not compared as if it were the student's", () => {
  const r = runPipeline({ adText: "Sample scholarship for students\nAttach CNIC", today: "2026-12-26", documents: [
    { id: "m", text: "SECONDARY SCHOOL CERTIFICATE\nName: Ali Raza\nFather's Name: Muhammad Raza\nDate of Birth: 15-01-2007" },
    { id: "f", text: "NATIONAL IDENTITY CARD\nName: Muhammad Raza\nFather Name: Ghulam Raza\nDate of Birth: 01-01-1975" },
  ] });
  assert.deepEqual(r.flags.filter((f) => f.kind.includes("mismatch")), []);
});

test("what the Scout could not place is shown, not dropped", () => {
  const ad = "Sample scholarship for students\nFamily income should be modest, see the prospectus for the exact limit.\nMinimum 60% marks in FSc";
  const r = runPipeline({ adText: ad, today: "2026-12-26", documents: [] });
  assert.ok(r.flags.find((f) => f.kind === "ad_unread").evidence[0].line.startsWith("Family income"));
  assert.ok(r.flags.some((f) => f.kind === "no_deadline"));
});
