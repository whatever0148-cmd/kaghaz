# AGENTRA submission text (Kaghaz)

**Project name:** Kaghaz (کاغذ)

**One line:** Five AI agents check a student's scholarship papers against the ad before they apply, and show the exact line behind every problem.

**Problem:** Students in Pakistan apply for scholarships and admissions with a stack of papers: matric and inter certificates, B-Form or CNIC, domicile and income certificates. A name spelled differently on two papers, a date of birth that doesn't match, marks under the ad's minimum, an income over its limit or a missing paper can get the application returned, sometimes after the last date.

**Solution:** Kaghaz reads the ad and photos of the papers in the browser. A Scout agent turns the ad into rules, a Reader agent reads each paper into fields, a Checker agent compares the papers with each other and with the ad, a Verifier agent keeps a flag only if its evidence is really in the ad or the paper, and a Planner agent orders the fixes. Each flag shows the ad line and a crop of the document line. An optional model, with the student's own key, explains the result in Urdu, Roman Urdu, English, Punjabi, Pashto or Sindhi.

**Tech stack:** Plain JavaScript on a static page (GitHub Pages), Tesseract.js 7 in the browser, optional OpenAI-compatible model (Google's Gemini API preset), Python and Pillow for the test set, Node's test runner.

**Results:** On a made-up test set of 32 students, 3 ads and 40 seeded problems: 40 of 40 caught on typed text, on flat scans and on phone-style photos, with no false alarms. The phone score reached 40 after one fix found on this same set. The layouts and ads are our own, so we also had a separate AI agent, which was not shown the code, write 30 ads and 40 papers in other styles. The first version read none of those ads and 5 of the papers fully right. The rewritten one read 113 of 138 ad rules and 31 of 40 papers right the first time it was scored. We then fixed what it missed, and the page now lists any ad line it could not check, so a missed rule never looks like a passed one.

**Privacy:** No upload, no server, no database. ID numbers are masked before any agent sees them and their lines are never cropped. The key stays in the browser tab.

**Third-party tools and data:** Tesseract.js (Apache-2.0) and its English data from jsDelivr; optional Gemini API; DejaVu fonts; background music generated in code. All people, papers and ads in the demo and test set are made up and marked SAMPLE.

**AI disclosure:** An AI coding assistant wrote most of the code and tests, directed by Ahmed. The demo video has captions and music, no voice-over, and shows no face.

**Links:**
- Live prototype: https://whatever0148-cmd.github.io/kaghaz/
- Source code: https://github.com/whatever0148-cmd/kaghaz
- Video: (add the link after uploading)
- Deck: docs/kaghaz-pitch-deck.pdf in the repo
