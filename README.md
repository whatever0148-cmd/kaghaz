# Kaghaz (کاغذ): check your scholarship papers before you apply

Kaghaz is a multi-agent checker for Pakistani students applying for a scholarship or admission. It reads the ad and photos of the student's documents, and flags anything that can get the application rejected: a name or father's name spelled differently across papers, a date of birth that doesn't match, marks under the ad's minimum, a domicile or income outside the ad's limits, an age over the limit, and missing papers. Each flag shows the exact line from the ad and a crop of the document line it comes from.

Live demo: https://whatever0148-cmd.github.io/kaghaz/

## The five agents

| Agent | Job | Model? |
|---|---|---|
| Scout (`src/scout.js`) | Reads the ad into rules: minimum marks, income limit (yearly limits turned monthly), domicile, age limit, last date, required papers. Every rule keeps the ad line it came from. | Rules engine. A model can add rules it missed, but only with a line copied exactly from the ad. |
| Reader (`src/reader.js`) | Reads each document's text (from Tesseract in the browser) into fields: name, father's name, date of birth, marks, province, income. Hides any ID number at once. | No |
| Checker (`src/checker.js`) | Compares the documents with each other and with the ad. A name that differs only by letters a photo can misread ("Iqbal" and "Igbal") is shown as "probably fine, check the paper". A real spelling difference ("Ahmad" and "Ahmed") is shown as a problem. | No |
| Verifier (`src/verifier.js`) | Keeps a flag only if every line it cites is really in the ad or in the document it names. A rule flag must cite the ad; a mismatch must cite two documents. Flags from a model pass the same test. | No |
| Planner (`src/planner.js`) | Puts the fixes in order, most urgent first, and counts the days to the last date. It suggests asking the issuing office or the scholarship office; it never states an office's procedure. | No |

An optional model (any OpenAI-compatible API with your own key; Google's Gemini API is the preset) explains the result in Urdu, Roman Urdu, English, Punjabi, Pashto or Sindhi. It gets the flags and steps only, never the photos.

## Results on the made-up test set

`eval/make_dataset.py` makes 32 fictional students with SAMPLE documents on generic templates (no real boards, seals or ID numbers) for three made-up ads, and seeds 40 problems: 5 each of name, date of birth, low marks, domicile, income and missing paper, 7 father's-name differences and 3 over-age. Six students are clean. Each paper is drawn twice: a flat scan, and a "phone" version that is tilted, blurred, darker, noisy and saved as a low-quality JPEG.

| Mode | Seeded problems caught | Serious flags no problem explains | "Couldn't read" notes |
|---|---|---|---|
| Typed text | 40 / 40 | 0 | 0 |
| Flat scans, read by Tesseract | 40 / 40 | 0 | 0 |
| Phone-style photos, read by Tesseract | 40 / 40 | 0 | 0 |

The first phone run caught 39 of 40: Tesseract read the paper's border as a "|" before the income line, so the income wasn't found. Kaghaz said it couldn't read it rather than guessing, and the Reader now skips border marks at the start of a line. Because that fix was made after seeing this test set, treat the phone score as optimistic. Run it yourself with `npm run eval` (results in `eval/results.json`).

### Wordings it had never seen

The table above uses our own wording, so it says little about new ads. For a harder check, a separate AI agent that was not shown the code wrote 30 ads and 40 papers (typed text) in many styles, each with its right answers. "Fully right" means every rule or field in it was read correctly.

| Version | Ads fully right | Ad rules right | Papers fully right |
|---|---|---|---|
| Before this work | 0 / 30 | 67 / 138 | 5 / 40 |
| Rewritten without opening the set, first score | 13 / 30 | 113 / 138 | 31 / 40 |
| More wordings added, knowing only the totals above | 18 / 30 | 124 / 138 | 33 / 40 |
| After reading the failures and fixing them | 26 / 30 | 136 / 138 | 40 / 40 |

**The second row is the fair number for wording Kaghaz has not met.** The last row is not a test any more, because the fixes were made while looking at the set. It is in `eval/blind.json`; run `npm run blind`. These ads are also made up, not real ones.

A missed rule must never look like a passed one, so the page now lists ad lines that look like rules but could not be checked, and says so when it finds no last date.

**A first look at real ads:** we gave the Scout the eligibility lines of two real PEEF scholarship pages (Master and Bachelor level, as listed on iub.edu.pk on 18 December 2026). It found the Punjab domicile rule and the income limits (Rs 40,000 and Rs 30,000 a month) on both. Its first try read "60% marks in BA/BSc" as an intermediate rule, so degree minimums are now passed to the student to check, and a line that exempts some students from the income limit is shown with the income flag. Two pages are only a start.

**What this does not show:** the documents follow a few clean layouts and the ads were written by us, so real certificates, handwriting and real ads will be harder. The next test is real public ads and real-looking (but fake) papers in more layouts.

## Privacy

- Photos are read by Tesseract inside the browser and never uploaded. The Tesseract code and its English language file are downloaded from jsDelivr the first time.
- Anything that looks like a CNIC or B-Form number is replaced with X's before it is stored, shown or sent anywhere, and its line is never cropped.
- The optional key stays in that browser tab only.

## Run it

```
npm install        # only for the Tesseract evaluation
npm test           # 20 tests of the agents
npm run blind      # score it on the 30 ads and 40 papers above
npm run dataset    # rebuild the made-up test set
npm run eval       # score it in text, scan and phone modes (a few minutes)
python3 -m http.server 8080   # then open http://localhost:8080
```

## Built with

Plain JavaScript modules, Tesseract.js 7 for reading photos, Python and Pillow for the test set, and an optional OpenAI-compatible model. Third-party tools: Tesseract.js (Apache-2.0), jsDelivr, DejaVu fonts for the made-up documents.

## Licence

MIT. Built by Ahmed. An AI coding assistant wrote most of the code and tests, directed by Ahmed.
