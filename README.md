# Badulla Central College — Exam Results Portal

A fast, accessible (WCAG 2.2 AA), mobile-first **2-page** examination results portal for **Badulla Central College, Badulla, Sri Lanka**, built with **HTML5**, **Tailwind CSS**, **CSS Design Tokens**, and **Vanilla JavaScript**.

## Pages
- **[`index.html`](index.html) (Home):** Hero overview, quick portal guide, official notices & deadlines, 2026–2027 exam calendar, and accessible FAQ accordion.
- **[`check-results.html`](check-results.html) (Check Results):** Dedicated result lookup form, loading skeletons, friendly empty/unpublished states, transcript summary KPIs, subject breakdown, SVG charts, and print/PDF view.

## 1. Quick Start (Run Locally)

Because the portal loads `data/results.json` via `fetch()`, serve the folder over a local static server:

```powershell
cd "C:\Users\sachintha\Desktop\New folder\school-exam-results-portal"
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

---

## 2. Sample Student Index Numbers (For Testing)

All 5 mock students have records across **3 published exams in 2026**: `Term 1`, `Mid-Term`, and `Term 2`.

| Index Number | Student Name | Class | Scenario Demonstrated | Optional DOB | Optional PIN |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BCC-2026-1042` | Amaya Perera | Grade 10-A | **Distinction + Upward Trend** (Rank 7 → 5 → 3) | `2011-05-14` | `4821` |
| `BCC-2026-1088` | Liam Fernando | Grade 11-B | **Consistent Pass / Credit** across 3 exams | `2010-09-22` | `3190` |
| `BCC-2026-1105` | Kavindu Silva | Grade 9-C | **Needs Support / Fail State** with warm next steps | `2012-03-08` | `7742` |
| `BCC-2026-1156` | Zainab Hassan | Grade 12-Science | **Major Improvement** (Needs Support → Merit → Credit) | `2009-11-03` | `5519` |
| `BCC-2026-1201` | Noah Jayawardena | Grade 10-B | **Mixed Strengths** (Arts/Languages A, Physics recovery) | `2011-08-19` | `6094` |

- **Test "Results Not Published Yet":** Select `Term 3`, `Final`, or `Mock` for `2026` (or any `2025` / `2024` archived exam).
- **Test Verification Error:** Enter a mismatched DOB or PIN for a student.

---

## 3. Connecting a Real Backend API

> **Important Security Note:** Never deploy `data/results.json` with real student records to production—shipping all student rows to the browser allows enumeration.

Open `js/app.js` and replace `lookupStudentResult(...)` with an HTTPS `POST` call to your backend (e.g., `/api/results/lookup`) that validates DOB/PIN, CAPTCHA token, and rate limits server-side before returning only the verified student's transcript.

---

## 4. Customizing Colors, Logo & School Name

- **Colors, Fonts, Spacing & Radii:** Edit CSS variables in [`styles/tokens.css`](styles/tokens.css) (`--color-primary`, `--color-accent`, `--color-gold`, etc.).
- **School Name, Address & Metadata:** Update [`index.html`](index.html) and the `school` object in [`data/results.json`](data/results.json).
- **Logo:** Replace the inline `<svg>` college shield emblem in [`index.html`](index.html).
