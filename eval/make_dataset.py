"""Make a made-up test set for Kaghaz: fictional students, generic SAMPLE documents, and seeded
mismatches. Nothing here is a real person, board, seal or ID number."""
import json, random, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else "data"
random.seed(2027)
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SERIF_B = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

FIRST = ["Ayesha", "Fatima", "Zainab", "Hira", "Sana", "Maryam", "Ali", "Usman", "Hamza", "Bilal", "Ahmad", "Hassan", "Iqra", "Rabia", "Saad", "Talha", "Mehwish", "Areeba", "Danish", "Noor"]
LAST = ["Khan", "Iqbal", "Raza", "Akhtar", "Malik", "Javed", "Aslam", "Siddiqui", "Anwar", "Rehman", "Shah", "Butt"]
FATHER_FIRST = ["Muhammad", "Abdul", "Ghulam", "Tariq", "Khalid", "Shahid", "Nasir", "Imran", "Zahid", "Arshad"]
# Real-world spelling variants that are NOT photo-reading slips.
VARIANTS = {"Ayesha": "Aisha", "Fatima": "Fatimah", "Zainab": "Zenab", "Maryam": "Mariam", "Usman": "Osman", "Ahmad": "Ahmed", "Hassan": "Hasan", "Bilal": "Bilaal", "Hamza": "Hamzah", "Rehman": "Rahman", "Siddiqui": "Siddiqi", "Javed": "Jawed", "Muhammad": "Mohammad", "Abdul": "Abdal", "Ghulam": "Gulam", "Tariq": "Tarik", "Khalid": "Khaled", "Shahid": "Shaheed", "Raza": "Rizvi", "Iqra": "Iqraa", "Anwar": "Anwer", "Akhtar": "Akhter", "Aslam": "Aslum", "Butt": "But", "Khan": "Kahn", "Malik": "Malick", "Shah": "Shaah", "Sana": "Sanaa", "Hira": "Heera", "Ali": "Aly", "Saad": "Sad", "Talha": "Talhah", "Mehwish": "Mahwish", "Areeba": "Areebah", "Danish": "Daanish", "Noor": "Nur", "Rabia": "Rabiya", "Nasir": "Naseer", "Imran": "Imraan", "Zahid": "Zaheed", "Arshad": "Arshid"}
PROVINCES = ["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan"]
DISTRICTS = {"Punjab": ["Lahore", "Faisalabad", "Multan", "Gujranwala"], "Sindh": ["Karachi", "Hyderabad"], "Khyber Pakhtunkhwa": ["Peshawar", "Mardan"], "Balochistan": ["Quetta"]}

ADS = [
  {"id": "ad1", "province": "Punjab", "minInter": 60, "maxIncome": 50000, "maxAge": 22, "ageOn": "31-01-2027", "deadline": "15 January 2027",
   "docs": ["matric", "inter", "domicile", "income", "id"],
   "text": "SAMPLE Merit Scholarship 2027 (fictional)\nEligibility: Intermediate (FSc/ICS/FA) passed with at least 60% marks.\nMonthly family income should not exceed Rs. 50,000.\nApplicants must hold domicile of Punjab.\nAge not more than 22 years on 31-01-2027.\nLast date to apply: 15 January 2027\nRequired documents:\n- Copy of Matric and Intermediate certificates\n- Domicile certificate\n- Income certificate of father/guardian\n- B-Form or CNIC"},
  {"id": "ad2", "province": "Sindh", "minInter": 70, "maxIncome": 60000, "maxAge": None, "deadline": "28-02-2027",
   "docs": ["inter", "domicile", "income", "id"],
   "text": "SAMPLE Need-Based Grant for Undergraduate Study (fictional)\nWho can apply: students of Sindh domicile who scored 70% or above in HSSC.\nFamily income: up to PKR 60,000 per month.\nDeadline: 28-02-2027\nAttach: HSSC result card, domicile, income proof and CNIC/B-Form copy."},
  {"id": "ad3", "province": None, "minInter": 65, "maxIncome": 900000, "maxAge": 24, "ageOn": None, "deadline": "March 10, 2027",
   "docs": ["matric", "inter", "income", "id"],
   "text": "SAMPLE National Talent Award (fictional)\nOpen to all provinces.\nMinimum 65% marks in Intermediate.\nAnnual family income not more than Rs 900,000.\nMaximum age 24 years.\nClosing date: March 10, 2027\nDocuments required: SSC and HSSC certificates, income certificate, CNIC or B-Form, two photographs."},
]

def person():
    first = random.choice(FIRST); last = random.choice(LAST)
    father = f"{random.choice(FATHER_FIRST)} {random.choice(LAST if random.random()<.5 else [last])}"
    y = random.randint(2006, 2008); m = random.randint(1, 12); d = random.randint(1, 28)
    prov = random.choice(PROVINCES)
    return {"name": f"{first} {last}", "father": father, "dob": f"{d:02d}-{m:02d}-{y}", "province": prov, "district": random.choice(DISTRICTS[prov]),
            "matric": random.randint(820, 1060), "inter": random.randint(760, 1040), "income": random.choice([28000, 35000, 42000, 45000, 48000, 52000, 58000])}

def variant(name):
    words = name.split()
    idx = [i for i, w in enumerate(words) if w in VARIANTS]
    i = random.choice(idx)
    words[i] = VARIANTS[words[i]]
    return " ".join(words)

def doc_lines(kind, p):
    if kind == "matric":
        return ["SAMPLE BOARD OF SECONDARY EDUCATION", "Secondary School Certificate (Matric) 2022", f"Name: {p['name']}", f"Father's Name: {p['father']}", f"Date of Birth: {p['dob']}", f"Roll No: {random.randint(100000, 999999)}", f"Marks Obtained: {p['matric']} / 1100", "SAMPLE - NOT A REAL DOCUMENT"]
    if kind == "inter":
        return ["SAMPLE BOARD OF INTERMEDIATE EDUCATION", "Higher Secondary School Certificate (Intermediate) 2024", f"Name of Candidate: {p['name']}", f"Father's Name: {p['father']}", f"Date of Birth: {p['dob']}", f"Marks Obtained: {p['inter']} / 1100", "SAMPLE - NOT A REAL DOCUMENT"]
    if kind == "id":
        return ["SAMPLE IDENTITY CARD (fictional)", f"Name: {p['name']}", f"Father Name: {p['father']}", f"Date of Birth: {p['dob']}", "Identity No: XXXXX-XXXXXXX-X", "SAMPLE - NOT A REAL DOCUMENT"]
    if kind == "domicile":
        return ["SAMPLE DOMICILE CERTIFICATE", f"Name: {p['name']}", f"Son/Daughter of: {p['father']}", f"District: {p['district']}", f"Province: {p['province']}", "SAMPLE - NOT A REAL DOCUMENT"]
    if kind == "income":
        return ["SAMPLE INCOME CERTIFICATE", f"Name of Applicant: {p['name']}", f"Father/Guardian Name: {p['father']}", f"Monthly Family Income: Rs. {p['income']:,}", "SAMPLE - NOT A REAL DOCUMENT"]

def render(lines, path, phone):
    W, H = 1400, 120 + 72 * len(lines)
    im = Image.new("RGB", (W, H), (250, 248, 240)); d = ImageDraw.Draw(im)
    d.rectangle([20, 20, W - 20, H - 20], outline=(60, 90, 60), width=4)
    head = ImageFont.truetype(SERIF_B, 38); body = ImageFont.truetype(random.choice([SERIF, SANS]), 32)
    y = 50
    for i, l in enumerate(lines):
        d.text((70, y), l, font=head if i == 0 else body, fill=(20, 20, 30)); y += 72
    if phone:
        im = im.rotate(random.uniform(-2.5, 2.5), expand=True, fillcolor=(180, 170, 150))
        im = im.filter(ImageFilter.GaussianBlur(random.uniform(0.6, 1.3)))
        px = im.load(); w, h = im.size
        shade = random.uniform(0.75, 0.95)
        for _ in range(int(w * h * 0.004)):
            x, yy = random.randrange(w), random.randrange(h); px[x, yy] = (120, 120, 120)
        im = im.point(lambda v: int(v * shade))
        im = im.resize((int(w * 0.7), int(h * 0.7)))
        im.save(path, quality=random.randint(55, 75))
    else:
        im.save(path)

ISSUES = ["name", "father", "dob", "inter_low", "domicile", "income", "missing", "age"]

def main():
    os.makedirs(f"{OUT}/img", exist_ok=True)
    cases = []
    seeded = 0
    n = 0
    plan = [[] for _ in range(32)]
    pool = []
    for k in ISSUES: pool += [k] * 5  # 40 seeded issues, 5 of each kind
    random.shuffle(pool)
    # 26 students carry issues, 6 are clean; no student gets the same kind twice.
    j = 0
    for k in pool:
        while k in plan[j % 26]: j += 1
        plan[j % 26].append(k); j += 1
    for i, issues in enumerate(plan):
        ad = ADS[i % len(ADS)]
        p = person()
        p["inter"] = max(p["inter"], int(11 * (ad["minInter"] + 3)))
        if ad["province"]: p["province"] = ad["province"]; p["district"] = random.choice(DISTRICTS[ad["province"]])
        p["income"] = min(p["income"], (ad["maxIncome"] if ad["maxIncome"] < 200000 else ad["maxIncome"] // 12) - 2000)
        docs = {k: dict(p) for k in ad["docs"]}
        truth = []
        for iss in issues:
            done = {t["kind"] for t in truth}
            if iss == "age" and not ad["maxAge"]: iss = "father" if "fatherName_mismatch" not in done else "name"
            if iss == "domicile" and not ad["province"]: iss = "name" if "name_mismatch" not in done else "father"
            if iss == "missing":
                drop = random.choice([d for d in ad["docs"] if d != "id" and d in docs and not any(t["doc"] == d for t in truth)])
                docs.pop(drop); truth.append({"kind": "missing_doc", "doc": drop}); continue
            has_dob = [d for d in docs if d in ("matric", "inter")]
            target = random.choice(has_dob if iss == "dob" and has_dob else [d for d in docs if d != "id"])
            if iss == "name": docs[target]["name"] = variant(p["name"]); truth.append({"kind": "name_mismatch", "doc": target})
            if iss == "father": docs[target]["father"] = variant(p["father"]); truth.append({"kind": "fatherName_mismatch", "doc": target})
            if iss == "dob":
                dd, mm, yy = p["dob"].split("-"); docs[target]["dob"] = f"{dd}-{mm}-{int(yy) + random.choice([-1, 1])}"; truth.append({"kind": "dob_mismatch", "doc": target})
            if iss == "inter_low":
                if "inter" in docs: docs["inter"]["inter"] = int(11 * (ad["minInter"] - random.randint(2, 8))); truth.append({"kind": "marks_below", "doc": "inter"})
            if iss == "domicile" and "domicile" in docs:
                docs["domicile"]["province"] = random.choice([x for x in PROVINCES if x != ad["province"]]); docs["domicile"]["district"] = DISTRICTS[docs["domicile"]["province"]][0]; truth.append({"kind": "domicile_outside", "doc": "domicile"})
            if iss == "income" and "income" in docs:
                cap = ad["maxIncome"] if ad["maxIncome"] < 200000 else ad["maxIncome"] // 12
                docs["income"]["income"] = cap + random.choice([5000, 8000, 15000]); truth.append({"kind": "income_over", "doc": "income"})
            if iss == "age":
                for d in docs.values():
                    dd, mm, yy = d["dob"].split("-"); d["dob"] = f"{dd}-{mm}-{int(yy) - (ad['maxAge'] - 18 + 1)}"
                p["dob"] = docs[next(iter(docs))]["dob"]
                truth.append({"kind": "age_over", "doc": "id"})
        seeded += len(truth)
        files = []
        for kind, dp in docs.items():
            lines = doc_lines(kind, dp)
            base = f"s{i+1:02d}-{kind}"
            render(lines, f"{OUT}/img/{base}.png", False)
            render(lines, f"{OUT}/img/{base}-phone.jpg", True)
            files.append({"id": kind, "type": kind, "text": "\n".join(lines), "clean": f"img/{base}.png", "phone": f"img/{base}-phone.jpg"})
        cases.append({"id": f"s{i+1:02d}", "ad": ad["id"], "documents": files, "truth": truth})
    json.dump({"ads": [{"id": a["id"], "text": a["text"]} for a in ADS], "today": "2026-12-20", "cases": cases}, open(f"{OUT}/cases.json", "w"), indent=1)
    print(len(cases), "students,", seeded, "seeded issues")

main()
