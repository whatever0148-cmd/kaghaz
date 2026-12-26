// Verifier agent: keeps a flag only if every piece of evidence it cites is really in the ad or the
// document it names. Flags from a model have to pass the same test.

/**
 * :param flags: Flags from the Checker or a model.
 * :param ad: {text} — the ad text the student gave.
 * :param docs: Documents with id and lines.
 * :return: {kept, dropped: [{flag, why}]}.
 */
export function verify(flags, ad, docs) {
  const adLines = new Set(String(ad.text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  const kept = [];
  const dropped = [];
  for (const f of flags) {
    const evs = Array.isArray(f.evidence) ? f.evidence : [];
    let why = null;
    if (!evs.length) why = "It cites no line from the ad or a document.";
    for (const e of evs) {
      if (why) break;
      if (e.doc === "ad") {
        const parts = String(e.line).split(" / ");
        if (!adLines.has(String(e.line)) && !parts.every((p) => adLines.has(p))) why = "The ad line it cites is not in the ad.";
      } else {
        const d = docs.find((x) => x.id === e.doc);
        if (!d) why = "It cites a document that was not given.";
        else if (!d.lines.includes(e.line)) why = "The document line it cites is not in that document.";
      }
    }
    const needsAd = ["missing_doc", "marks_below", "domicile_outside", "income_over", "age_over", "deadline"].includes(f.kind);
    if (!why && needsAd && !evs.some((e) => e.doc === "ad")) why = "A rule flag has to cite the ad.";
    const needsTwoDocs = /_mismatch$/.test(f.kind);
    if (!why && needsTwoDocs && new Set(evs.filter((e) => e.doc !== "ad").map((e) => e.doc)).size < 2) why = "A mismatch has to cite two documents.";
    if (why) dropped.push({ flag: f, why }); else kept.push(f);
  }
  return { kept, dropped };
}
