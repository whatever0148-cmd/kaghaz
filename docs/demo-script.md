# Kaghaz demo video script (about 3 minutes)

AGENTRA asks for a 2 to 5 minute video. Record the screen of the live page and speak over it in your own voice. Everything shown is the built-in SAMPLE case, with made-up people and papers.

## 0:00 to 0:25 — the problem
On screen: the Kaghaz page, top section.
Say: "When students in Pakistan apply for a scholarship, they send five or six papers. If the name is spelled one way on the matric certificate and another way on the income certificate, or one paper is missing, the form can come back, sometimes after the last date. Kaghaz checks the papers against the ad before the student applies."

## 0:25 to 1:10 — load the sample
On screen: press "Try a made-up sample". The ad text fills in, then three document photos appear one by one while they are read.
Say: "This is a made-up ad from a Sindh scholarship, and three made-up papers photographed on a phone. The photos are read right here in the browser with Tesseract. Nothing is uploaded, and any ID number is replaced with X's before the agents see it."

## 1:10 to 2:00 — the result
On screen: the summary, then the red flags.
Say: "Kaghaz found two things that can get this application rejected. First, the ad asks for an intermediate certificate, and there isn't one. Second, the student's name on the income certificate isn't the same as on the other papers." Point at the two crops. "Each flag shows the exact line from each paper, so the student can see it for themselves, not just take our word for it."
Then point at the steps: "And here are the fixes in order, with the slowest one first, and the days left to apply."

## 2:00 to 2:40 — how it works
On screen: open "What each agent did".
Say: "There are five agents. The Scout reads the ad into rules. The Reader reads each paper. The Checker compares them. The Verifier throws away any flag whose evidence isn't really in the ad or the paper, so the system can't make up a problem. The Planner puts the fixes in order. None of this needs an AI model or a key."

## 2:40 to 3:10 — the explanation (optional)
On screen: Settings, add a free Gemini key, choose Urdu, press "Explain this to me".
Say: "If the student adds their own free key, a model explains the result in Urdu or another language. It only gets the flags and the steps, never the photos."
(If you don't add a key, skip this part and say: "A model can also explain this in Urdu, using the student's own key.")

## 3:10 to 3:30 — results and close
On screen: the README's results table, or the deck's results slide.
Say: "On a made-up test set of 32 students and 40 seeded problems, Kaghaz caught all 40 on phone-style photos with no false alarms. Real papers will be harder, so testing on real ads is next. Kaghaz is open source. Thank you."
