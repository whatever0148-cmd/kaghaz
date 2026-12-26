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

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const SEP = "[\\s,.\\-/]*";
const DATE_FORMS = [
  [new RegExp("\\b(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})\\b", "gi"), (m) => [m[3], Number(m[2]), m[1]]],
  [new RegExp("\\b(\\d{1,2})\\s?[-/.]\\s?(\\d{1,2})\\s?[-/.]\\s?(\\d{4}|\\d{2})\\b", "gi"), (m) => [m[1], Number(m[2]), m[3]]],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?${SEP}(?:of\\s+)?${MONTH}\\b${SEP}(\\d{4}|\\d{2})\\b`, "gi"), (m) => [m[1], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, m[3]]],
  [new RegExp(`\\b${MONTH}${SEP}(\\d{1,2})(?:st|nd|rd|th)?\\b${SEP}(\\d{4})\\b`, "gi"), (m) => [m[2], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, m[3]]],
];

/**
 * Every date in a text, in order. Reads day-first numbers (15-01-2027, 15/1/27), 2027-01-15,
 * and dates with a month name in either order.
 *
 * :return: A list of {iso, index, end}.
 */
export function findDates(s) {
  const text = String(s ?? "");
  const found = [];
  for (const [re, parts] of DATE_FORMS) {
    for (const m of text.matchAll(re)) {
      const [d, mo, yy] = parts(m);
      let y = Number(yy);
      if (yy.length === 2) y += y > 50 ? 1900 : 2000;
      if (mo < 1 || mo > 12 || y < 1900 || y > 2100) continue;
      const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const t = Date.parse(iso + "T00:00:00Z");
      if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso) continue;
      const end = m.index + m[0].length;
      if (!found.some((f) => m.index < f.end && end > f.index)) found.push({ iso, index: m.index, end });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** The first date in a text as YYYY-MM-DD, or null. */
export function readDate(s) {
  return findDates(s)[0]?.iso ?? null;
}

const UNIT = { lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, million: 1e6, thousand: 1e3, hazar: 1e3, k: 1e3 };
const YEARLY = /\b(annual(?:ly)?|yearly|per\s+(?:annum|year)|a\s+year|p\.?\s?a\b)|\/\s*(?:year|yr|annum)/i;
const MONTHLY = /\b(monthly|per\s+month|a\s+month|p\.?\s?m\b)|\/\s*month/i;

/**
 * Every rupee amount in a text, with its period when one is written next to it.
 *
 * :return: A list of {amount, index, end, period} where period is "month", "year" or null.
 */
export function findMoney(s) {
  const text = String(s ?? "");
  const out = [];
  const re = /(?:(rs|pkr|rupees|₨)\.?\s*:?\s*)?(?<![\d.,-])(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d+)?\s*(lakhs?|lacs?|million|thousand|hazar|k)?\b\s*(\/-|\/=|rupees|pkr|rs\b)?/gi;
  for (const m of text.matchAll(re)) {
    const amount = Number(m[2].replace(/,/g, "") + (m[3] || "")) * (UNIT[(m[4] || "").toLowerCase()] || 1);
    const marked = Boolean(m[1] || m[4] || m[5] || /,/.test(m[2]));
    if (!marked && amount < 5000) continue;                    // "3 years", "BPS 16", "2027"
    if (amount < 500) continue;
    const end = m.index + m[0].length;
    const after = text.slice(end, end + 28).split(/[;.]\s|\bor\b|\(/)[0];
    out.push({ amount, index: m.index, end, period: YEARLY.test(after) ? "year" : MONTHLY.test(after) ? "month" : null });
  }
  return out;
}

/**
 * A monthly income from a line, whichever way it is written.
 *
 * :param context: The whole line, when `s` is only part of it ("Annual income below Rs ...").
 * :return: Rupees a month, or null.
 */
export function monthlyIncome(s, context = s) {
  const all = findMoney(s);
  if (!all.length) return null;
  const pick = all.find((a) => a.period === "month") || all.find((a) => a.period === "year") || all[0];
  const yearly = pick.period === "year" || (pick.period === null && YEARLY.test(context) && !MONTHLY.test(context));
  return Math.round(yearly ? pick.amount / 12 : pick.amount);
}

/** Read a rupee amount like "Rs. 45,000", "PKR 45000" or "1.5 lakh". */
export function readAmount(s) {
  const m = String(s ?? "").replace(/(?<=\d),(?=\d{2,3})/g, "").match(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|million|thousand|hazar)?/i);
  return m ? Number(m[1]) * (UNIT[(m[2] || "").toLowerCase()] || 1) : null;
}

const PROVINCES = [
  ["khyber pakhtunkhwa", /\bk\.?p\.?k?\b\.?|\bkhyber[\s-]*pa(?:kh|k)?h?t(?:u|oo)n\s?khwa\b/i],
  ["gilgit-baltistan", /\bgilgit[\s-]*baltistan\b|\bg\.?b\b\.?/i],
  ["azad jammu and kashmir", /\ba\.?j\.?\s?&?\s?k\b\.?|\bazad\s+(?:jammu\s*(?:and|&)\s*)?kashmir\b/i],
  ["islamabad", /\bislamabad\b|\bi\.?c\.?t\b\.?|\bfederal (?:area|capital)\b/i],
  ["punjab", /\bpunjab\b/i],
  ["sindh", /\bsindh?\b/i],
  ["balochistan", /\bbalo?u?chistan\b/i],
];
export const ALL_PROVINCES = PROVINCES.map(([name]) => name).sort();

/** The provinces and territories named in a text, by their usual names. */
export function findProvinces(s) {
  return PROVINCES.filter(([, re]) => re.test(String(s ?? ""))).map(([name]) => name);
}

/** Take board names out, because "Board of Intermediate and Secondary Education" says nothing about the paper. */
export function withoutBoards(s) {
  return String(s ?? "").replace(/\b(?:federal )?board of (?:intermediate|secondary)[^,\n]*?education\b/gi, " ").replace(/\bf?bise\b/gi, " ");
}

const INTER = /\b(intermediate|inter(?!-?\s?(?:provincial|national|view|board))|h\.?s\.?s\.?c|h\.s\.c|higher secondary(?: school)?(?: certificate)?|f\.?\s?sc|f\.?a\b(?!\w)|i\.?cs|i\.?com|a[\s-]?levels?|12th|class (?:12|xii)|twelve years|12 years)\b/i;
const MATRIC = /\b(matric(?:ulation)?|s\.?s\.?c|secondary school(?: certificate)?|o[\s-]?levels?|10th|class (?:10|x))\b/i;
const DEGREE = /\b(b\.?a|b\.?sc|b\.?s|bba|b\.?com|b\.?ed|m\.?a|m\.?sc|m\.?s|m\.?phil|mba|bachelor'?s?|master'?s?|graduation|graduate degree|degree|14 years|16 years|sixteen years|fourteen years)\b/i;

/**
 * Which school levels a text names, with where each one stands.
 *
 * :return: A list of {level: "matric" | "inter" | "degree", index}.
 */
export function findLevels(s) {
  let text = withoutBoards(s);
  const out = [];
  const take = (level, re) => {
    for (let m = text.match(re); m; m = text.match(re)) {
      out.push({ level, index: m.index });
      text = text.slice(0, m.index) + " ".repeat(m[0].length) + text.slice(m.index + m[0].length);
    }
  };
  take("inter", INTER);          // before matric: "higher secondary school" holds "secondary school"
  take("matric", MATRIC);
  take("degree", DEGREE);
  return out.sort((a, b) => a.index - b.index);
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
