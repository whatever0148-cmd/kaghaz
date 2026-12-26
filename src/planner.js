// Planner agent: turns kept flags into steps, most urgent first. It only suggests; it does not
// state any office's procedure, because that varies and the ad is the authority.
import { docName } from "./checker.js";

const ORDER = { high: 0, medium: 1, low: 2, info: 3 };

/**
 * :param flags: Flags the Verifier kept.
 * :param ad: The read ad.
 * :param today: YYYY-MM-DD.
 * :return: {steps: [{text, severity, flag}], ready: boolean, summary}.
 */
export function plan(flags, ad, today) {
  const steps = [];
  const sorted = [...flags].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  for (const f of sorted) {
    let text = null;
    if (f.kind === "missing_doc") text = `Get your ${f.title.replace(" is missing", "").toLowerCase()} and add it.`;
    if (f.kind === "name_mismatch" || f.kind === "fatherName_mismatch" || f.kind === "dob_mismatch") {
      const d = f.evidence[1]?.docType;
      text = f.severity === "low"
        ? `Look at your ${docName(d).toLowerCase()} and confirm the spelling. If it matches, ignore this.`
        : `Ask the office that issued your ${docName(d).toLowerCase()} how to correct it, or ask the scholarship office whether they accept the difference. Do this first, because corrections take time.`;
    }
    if (["marks_below", "domicile_outside", "income_over", "age_over"].includes(f.kind)) text = "By the ad's own rule you may not be eligible. Ask the scholarship office before you spend money on attestation or fees.";
    if (f.kind === "check_yourself") text = "Compare your degree marks with the ad's minimum yourself.";
    if (f.kind === "unread") text = "Add a clearer photo, flat and in daylight, or type the value yourself.";
    if (f.kind === "ad_unread") text = "Read the ad lines marked as not checked, and compare them with your papers yourself.";
    if (f.kind === "no_deadline") text = "Find the last date and write it down before anything else.";
    if (f.kind === "deadline") text = f.daysLeft < 0 ? "The last date has passed. Check whether the office has extended it." : `Plan to submit a few days before ${f.detail.replace("Last date: ", "").replace(".", "")}, in case of a queue or a document problem.`;
    if (text && !steps.some((s) => s.text === text)) steps.push({ text, severity: f.severity, flag: f.id });
  }
  const blockers = flags.filter((f) => f.severity === "high" && f.kind !== "deadline").length;
  const summary = blockers === 0
    ? "No problems found in what could be read. Check the ad itself before you submit."
    : `${blockers} problem${blockers === 1 ? "" : "s"} could get the application rejected.`;
  return { steps, ready: blockers === 0, summary };
}
