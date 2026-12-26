// Scout agent: turns a scholarship or admission ad into rules. Every rule keeps the ad line it
// came from, so the Verifier can drop anything the ad doesn't say.
import { ALL_PROVINCES, findDates, findLevels, findProvinces, monthlyIncome, withoutBoards } from "./text.js";

const LEVEL_RULE = { matric: "minMatricPercent", inter: "minInterPercent", degree: "minDegreePercent" };

// --- last date ----------------------------------------------------------

const EXTENDED = /\b(extended|extension|revised|previously|now be read|instead of|new (?:last|closing|due) date)\b/i;
const LAST_DATE = /\b(last (?:date|day)|deadline|clos(?:ing|es?|ed)\b|final (?:date|day)|cut-?off|(?:window|portal|registration|admissions?|appl(?:y|ications?))\b.{0,40}\b(?:end|open|till|until|to|from)s?|due date|apply (?:online )?(?:by|before|till|until)|(?:submit(?:ted)?|submission|reach(?:es)?|receiv(?:e|ed)|accept(?:ed)?|send|sent|post(?:ed)?|deposit(?:ed)?)\b.{0,50}\b(?:by|before|till|until|up ?to|ends?)|on or before|(?:not|no) later than|latest by|(?:appl(?:y|ications?)|forms?)\b.{0,80}\b(?:by|before|till|until|up ?to|ends?|invited)|(?:received|submitted|sent) after)\b/i;
const RANGE = /\b(window|open|from|between|start)\b/i;
const OTHER_DATE = /\b(test|interview|result|merit list|announce|classes|commence|orientation|fee (?:deposit|submission|payment)|hard cop(?:y|ies)|as on|as of|born|issued|advertis)/i;

function readDeadline(lines) {
  let best = null;
  lines.forEach((l, i) => {
    if (!LAST_DATE.test(l) && !EXTENDED.test(l)) return;
    let dates = findDates(l);
    let line = l;
    if (!dates.length && lines[i + 1]) {        // the date can stand on the next line
      dates = findDates(lines[i + 1]);
      line = `${l} / ${lines[i + 1]}`;
    }
    if (!dates.length) return;
    const extended = EXTENDED.test(l);
    const score = (extended ? 4 : 0) + (/last (?:date|day)|deadline|clos/i.test(l) ? 2 : 1) - (OTHER_DATE.test(l) ? 2 : 0);
    // "extended from 10 January to 25 January": the later one holds
    const at = l.search(LAST_DATE);
    const value = extended || (RANGE.test(l) && dates.length === 2 && !OTHER_DATE.test(l)) ? dates.map((d) => d.iso).sort().at(-1) : (dates.find((d) => line === l && d.index > at) || dates[0]).iso;
    if (!best || score > best.score) best = { kind: "deadline", value, line, lineNo: i + 1, score };
  });
  if (!best) return null;
  const { score, ...rule } = best;
  return rule;
}

// --- income -------------------------------------------------------------

const INCOME = /\b(incomes?|earn(?:s|ing|ings)?|salar(?:y|ies)|pay of|living on)\b/i;
const AT_MOST = /(not (?:be )?(?:more|exceed|above|over|greater)|(?:do|does|must|should|shall|may) not (?:exceed|cross|be (?:more|above|over|higher))|no more|less than|lower than|up ?to|below|under|within|maxim|\bmax\b|ceiling|limit|\bcap(?:ped)?\b|or (?:less|below|lower|under)|(?:no|not) (?:higher|above|beyond|over)|(?:not|never) cross|beneath|at most|earn more than .* not eligible|equal to or less|smaller than|≤|<|threshold|not exceeding|exceeding .* not eligible)/i;

function readIncome(lines) {
  for (const [i, l] of lines.entries()) {
    if (!INCOME.test(l)) continue;
    for (const [whole, line] of [[l, l], [`${l} ${lines[i + 1] ?? ""}`, `${l} / ${lines[i + 1]}`]]) {      // a wrapped line
      if (!AT_MOST.test(whole)) continue;
      const value = monthlyIncome(whole.slice(whole.search(INCOME)), whole) ?? monthlyIncome(whole);
      if (value) return { kind: "maxMonthlyIncome", value, line, lineNo: i + 1 };
    }
  }
  return null;
}

// --- marks --------------------------------------------------------------

const NOT_A_MINIMUM = /\b(tuition|fees?|cover(?:s|ed|age)?|waive[rd]?|discount|quotas?|seats?|reserved?|weight(?:age)?|attendance|entry test|admission test|aptitude|test|interview|concession|relax(?:ed|ation|able)?|stipend|maintain|continu|renew|retain|hostel|funded|reimburse|merit formula|aggregate formula|loan|repay|every semester|each semester)/i;

/** Pair each percentage in a line with the school levels it is about. */
function pairPercents(l) {
  const percents = [...l.matchAll(/(\d{2}(?:\.\d+)?)(?:\s*%|\s*per\s?cent\b)/gi)].filter((m) => !/\d/.test(l[m.index - 1] || "")).map((m) => ({ value: Number(m[1]), index: m.index, end: m.index + m[0].length }));
  const levels = findLevels(l);
  if (!percents.length) return [];
  // "Intermediate: 55% in Matric" asks for matric marks, whatever stands before the number.
  const direct = percents.map((p) => {
    const m = l.slice(p.end).match(/^\s*(?:marks\s+)?in\s+(?:the\s+)?([\w./]+)/i);
    return m ? findLevels(m[1]).map((x) => x.level) : [];
  });
  if (levels.length && percents.length === 1 && direct[0].length && percents[0].index > levels[0].index) return [{ value: percents[0].value, levels: levels.some((x) => x.index > percents[0].end + 30) ? levels.filter((x) => x.index > percents[0].end).map((x) => x.level) : direct[0], around: l }];
  // "60% in Matric and 70% in FSc" names the level after the number; "Matric 60%, FSc 70%" before it.
  const after = !levels.length || percents[0].index < levels[0].index;
  return percents.map((p, i) => {
    const from = after ? p.end : i ? percents[i - 1].end : 0;
    const to = after ? percents[i + 1]?.index ?? l.length : p.index;
    const own = levels.filter((x) => x.index >= from && x.index < to).map((x) => x.level);
    const around = l.slice(i ? percents[i - 1].end : 0, percents[i + 1]?.index ?? l.length);
    return { value: p.value, levels: [...new Set(own)], around };
  });
}

function readMarks(lines) {
  const rules = [];
  let loose = null;
  for (const [i, l] of lines.entries()) {
    if (/\b(weightage|merit (?:formula|calculation|will be)|quota)\b/i.test(l)) continue;
    for (const p of l.split(/(?<=[^\d.][.;])\s+(?=[A-Z])/).flatMap(pairPercents)) {
      if (NOT_A_MINIMUM.test(p.around)) continue;
      for (const level of p.levels) {
        const kind = LEVEL_RULE[level];
        if (!rules.some((r) => r.kind === kind)) rules.push({ kind, value: p.value, line: l, lineNo: i + 1 });
      }
      if (!p.levels.length && !loose && /\b(marks|score|secured|obtained|academic|examination)\b/i.test(l)) loose = { kind: "minInterPercent", value: p.value, line: l, lineNo: i + 1 };
    }
  }
  // "At least 60% marks in the last examination": for school leavers that is the intermediate one.
  if (!rules.length && loose) rules.push(loose);
  return rules;
}

// --- age ----------------------------------------------------------------

const AGE = /\b(age|(?:be|are|is) (?:under|below) \d{2}(?= (?:when|on|at|by|years))|aged|ages|years old|years of age|(?:older|younger) than|years (?:or|and) (?:younger|older|below|under))\b/i;

/** The largest whole age a line allows, or null when it only sets a minimum. */
export function maxAgeIn(l) {
  if (!AGE.test(l)) return null;
  const n = (re) => { const m = l.match(re); return m ? Number(m[1]) : null; };
  const barred = l.match(/\b(?:over|above|older than|more than|exceeding)\s+(\d{2})\b.*\b(?:not eligible|cannot apply|can not apply|will not be|need not apply)/i);
  if (barred) return Number(barred[1]);
  const limit = n(/\b(?:age limit|upper age)\D{0,12}(\d{2})\s*years?\b/i);
  if (limit && !/\b(at least|minimum)\b/i.test(l)) return limit;
  const range = l.match(/(\d{2})\s*(?:years?)?\s*(?:-|–|—|to|and)\s*(\d{2})\b(?!\s*[-/.]\s*\d)/i);
  if (range && Number(range[2]) > Number(range[1]) && Number(range[2]) < 70) return Number(range[2]);
  const most = n(/(?:not\s+(?:be\s+)?(?:more|older|over|above|greater|exceed(?:ing)?)(?:\s+than)?|no(?:t)?\s+(?:more|older)\s+than|exceed(?:ing)?|maximum(?:\s+age)?(?:\s+limit)?|max\.?(?:\s+age)?|up\s?to|upper age(?:\s+limit)?)\D{0,25}?(\d{2})\b/i);
  if (most) return most;
  const orLess = n(/(\d{2})\s*(?:years?)?(?:\s+of\s+age)?\s*(?:or|and|&)\s*(?:younger|below|under|less)/i);
  if (orLess) return orLess;
  const strict = n(/(?<!not\s)(?<!not be\s)\b(?:under|below|less than|younger than)\D{0,12}?(\d{2})\b/i);
  if (strict) return strict - 1;
  if (/\b(at least|minimum|not less than|above|over|older than|or (?:above|older|more))\b/i.test(l)) return null;
  return n(/age limit\D{0,12}(\d{2})\b/i) ?? n(/(\d{2})\s*years/i);
}

function readAge(lines) {
  for (const [i, l] of lines.entries()) {
    const value = maxAgeIn(l);
    if (!value) continue;
    const rule = { kind: "maxAge", value, line: l, lineNo: i + 1 };
    const on = findDates(l)[0];
    if (on) rule.on = on.iso;
    return rule;
  }
  return null;
}

// --- domicile -----------------------------------------------------------

const DOMICILE = /\b(domiciled?|permanent residents?|residents? of|bonafide|belong(?:s|ing)? to|hail(?:ing)? from|(?:students?|applicants?|candidates?|(?:young )?people|boys|girls|youth|those|families) (?:only )?(?:from|of|living in|residing in|based in)|only for|resid(?:e|ing) in|living in)\b/i;
const ONLY_NOT = /\b(except|excluding|other than|excluded|not eligible|cannot apply|can not apply|barring)\b/i;
const BULLET = /^(?:[-•*●▪·–o]\s|\(?[\divx]{1,4}[.)]\s)/i;

function readDomicile(lines) {
  for (const [i, whole] of lines.entries()) {
    const l = withoutBoards(whole);
    if (!DOMICILE.test(l)) continue;
    let found = findProvinces(l.slice(l.search(DOMICILE)));
    if (!found.length) found = findProvinces(l);
    let line = whole;
    if (!found.length && /[:]\s*$/.test(l)) {
      for (let k = i + 1; k < lines.length && findProvinces(lines[k]).length; k += 1) {
        found.push(...findProvinces(lines[k]));
        line += ` / ${lines[k]}`;
      }
    }
    if (!found.length) continue;
    const value = ONLY_NOT.test(l) ? ALL_PROVINCES.filter((p) => !found.includes(p)) : [...new Set(found)];
    return { kind: "domicile", value, line, lineNo: i + 1 };
  }
  return null;
}

// --- papers -------------------------------------------------------------

const PAPERS_HEAD = /\b(required documents|(?:attachments|enclosures|papers|documents) (?:needed|required|to be \w+)|list of (?:documents|papers)|documents? (?:required|needed|to (?:be )?(?:attach|submit|bring|upload))|(?:following|supporting|necessary) (?:documents|papers)|documents?\s*:|checklist|papers? (?:required|to attach))/i;
const PAPERS_ASK = /\b(attach(?:ed)?|enclos(?:e|ed|ing)|along with|copies of|copy of|photocop(?:y|ies)|submit|bring|upload|provide|accompanied by|attested)\b/i;

/** Which papers a line names. */
function papersIn(l) {
  const out = findLevels(l).map((x) => x.level).filter((x) => x !== "degree");
  if (/\b(cnics?|nic|nicop|b[\s-]?form|form[\s-]?b|bay[\s-]?form|(?:national )?identity cards?|id cards?|smart card|child registration certificate)\b/i.test(l)) out.push("id");
  if (/\bdomicile\b/i.test(l)) out.push("domicile");
  if (/\b(income (?:certificate|proof|statement|affidavit|slip)|(?:salary|pay|wage) (?:slips?|certificate)|(?:proof|certificate|affidavit|evidence|statement) of (?:\w+['’]?s? ){0,3}(?:monthly |annual )?income)\b/i.test(l)) out.push("income");
  return out;
}

function readPapers(lines) {
  const cited = [];
  const papers = [];
  let open = false;
  lines.forEach((l, i) => {
    if (!l) { if (open && papers.length) open = false; return; }
    const head = PAPERS_HEAD.test(l);
    if (head) open = true;
    else if (open && !BULLET.test(l) && !papersIn(l).length) { open = false; return; }
    if (!head && !open && !PAPERS_ASK.test(l)) return;
    // "60% marks in Matric" or "Punjab domicile holders" is a rule, not a paper to attach
    if (!open && !head && /%|per ?cent/i.test(l)) return;
    const here = papersIn(l);
    if (here.length) { papers.push(...here); cited.push([l, i + 1]); }
  });
  if (!papers.length) return null;
  return { kind: "requiredDocs", value: [...new Set(papers)], line: cited.map(([l]) => l).join(" / "), lineNo: cited[0][1] };
}

/**
 * Read an ad.
 *
 * :param text: The ad's text, as typed, pasted or read from a photo.
 * :return: {ok, title, rules: [{kind, value, line, lineNo}], unread: [lines with numbers it could not place]}.
 *   A rule spread over several lines joins them with " / ".
 */
export function readAd(text) {
  if (typeof text !== "string" || text.trim().length < 20) return { ok: false, reason: "Paste the ad's text, or add a clear photo of it." };
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const rules = [...readMarks(lines), readIncome(lines), readAge(lines), readDomicile(lines), readDeadline(lines), readPapers(lines)].filter(Boolean);
  const placed = new Set(rules.flatMap((r) => [r.line, ...r.line.split(" / ")]));
  const unread = [];
  const have = new Set(rules.map((r) => r.kind));
  // A line that names a topic no rule was made for is handed to the student instead of being dropped.
  const topics = [["deadline", LAST_DATE], ["maxMonthlyIncome", INCOME], ["maxAge", AGE], ["domicile", DOMICILE]];
  lines.forEach((l, i) => {
    if (placed.has(l) || !l) return;
    const numbers = /\d/.test(l) && /\b(marks|income|age|date|domicile)\b|%/i.test(l);
    if (numbers || topics.some(([kind, re]) => !have.has(kind) && re.test(l))) unread.push({ line: l, lineNo: i + 1 });
  });
  return { ok: true, title: lines.find((l) => l.length > 3) || "", rules, unread };
}
