// Small text helpers shared by the agents.

/** Lower-case, drop dots and extra spaces, so "M. Iqbal " and "m iqbal" compare equal. */
export function norm(s) {
  return String(s ?? "").toLowerCase().replace(/[.'`’,:;]/g, " ").replace(/\s+/g, " ").trim();
}

/** Edit distance between two strings. */
export function editDistance(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[m][n];
}

// Characters a text reader often swaps on a phone photo.
const CONFUSABLE = [["q", "g"], ["l", "i"], ["l", "1"], ["i", "1"], ["o", "0"], ["s", "5"], ["b", "h"], ["e", "c"], ["n", "h"], ["u", "v"], ["a", "o"], ["t", "f"], ["rn", "m"], ["cl", "d"], ["vv", "w"], ["ii", "u"]];

/** Fold confusable characters to one form, so a reading slip compares equal. */
export function fold(s) {
  let t = norm(s);
  for (const [x, y] of CONFUSABLE) t = t.split(y).join(x);
  return t;
}

/**
 * Compare two names.
 *
 * :return: "same", "reading" (differs only by characters a photo reader swaps), "short" (one is
 *   an initial of the other, like "M. Iqbal" and "Muhammad Iqbal"), or "different".
 */
export function compareNames(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return "different";
  if (x === y) return "same";
  if (fold(x) === fold(y)) return "reading";
  const wx = x.split(" "), wy = y.split(" ");
  if (wx.length === wy.length && wx.every((w, i) => w === wy[i] || (w.length === 1 && wy[i].startsWith(w)) || (wy[i].length === 1 && w.startsWith(wy[i])))) return "short";
  return "different";
}

/** Read a date written D-M-YYYY, D/M/YYYY or D.M.YYYY, or "14 March 2007". Returns YYYY-MM-DD or null. */
export function readDate(s) {
  const t = String(s ?? "").trim();
  let m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
  let d, mo, y;
  if (m) { [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]; }
  else {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/) || null;
    if (m) { d = Number(m[1]); mo = months.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; y = Number(m[3]); }
    else {
      m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
      if (!m) return null;
      mo = months.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; d = Number(m[2]); y = Number(m[3]);
    }
  }
  if (!mo || mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dt = new Date(iso + "T00:00:00Z");
  return dt.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Read a rupee amount like "Rs. 45,000" or "PKR 45000". */
export function readAmount(s) {
  const m = String(s ?? "").replace(/(?<=\d),(?=\d{3})/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

/** Whole days from one ISO date to another. */
export function daysBetween(a, b) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

/** Age in whole years on a date. */
export function ageOn(dob, on) {
  const [y1, m1, d1] = dob.split("-").map(Number);
  const [y2, m2, d2] = on.split("-").map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}
