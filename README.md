# Badulla Central College — Exam Results Portal

A fast, accessible (**WCAG 2.2 AA**), mobile-first **2-page** examination results portal for **Badulla Central College, Badulla, Sri Lanka**, built with **HTML5**, **Tailwind CSS**, **CSS Design Tokens**, and **Vanilla ES6+ JavaScript**, designed for deployment on a **scalable AWS architecture** capable of handling massive Results Day traffic spikes.

---

## Table of Contents

- [Group Members & Workload Distribution](#-group-members--workload-distribution)
- [AWS Cloud Architecture (Scalable Design)](#-aws-cloud-architecture-scalable-design)
  - [Traffic Behaviour](#-traffic-behaviour)
  - [Request Flow](#-request-flow)
  - [Key AWS Components](#-key-aws-components)
  - [Architecture & Security Benefits](#-architecture--security-benefits)
- [Portal Features & Pages](#-portal-features--pages)
- [Project Structure](#-project-structure)
- [Getting Started (Run Locally)](#-getting-started-run-locally)
- [Deploying on Amazon Linux 2023 + Apache (EC2)](#-deploying-on-amazon-linux-2023--apache-ec2)
- [Sample Student Records (Testing Guide)](#-sample-student-records-testing-guide)
- [Grading Scale](#-grading-scale)
- [Connecting a Real Backend API (Production Security)](#-connecting-a-real-backend-api-production-security)
- [Customization](#-customization)

---

## 👥 Group Members & Workload Distribution

**Project Scenario:** *Scenario 3 — School Exam-Results Portal*

| Student ID | Assigned Area | Key Responsibilities & Deliverables |
| :--- | :--- | :--- |
| **ITBIN-2313-0078** | **Scenario & EC2 Provisioning** | • Defined **Scenario 3** requirements (low baseline traffic vs. high Results Day spikes).<br>• Launched a free-tier eligible **Amazon EC2** instance running **Amazon Linux 2023** in the selected AWS Region.<br>• Configured **AWS Resource Tags** (`Name`, `Owner`, `Project`) for resource tracking and management.<br>• Outlined the production scaling design using an **Application Load Balancer** and **Auto Scaling**. |
| **ITBIN-2313-0089** | **EC2 Security & Access Control** | • Created and securely managed the **SSH Key Pair** (keeping the private key off GitHub).<br>• Configured the **AWS Security Group** following the **Principle of Least Privilege**: opened **Port 22 (SSH)** restricted strictly to a specific IP address and **Port 80 (HTTP)** for public web access.<br>• Verified SSH connectivity and confirmed blocked/refused traffic on closed ports. |
| **ITBIN-2313-0007** | **Apache Deployment & EC2 Lifecycle** | • Installed and verified the **Apache (`httpd`)** web server on Amazon Linux 2023 (`sudo systemctl status httpd`).<br>• Deployed portal files into `/var/www/html/` and verified live site access via the EC2 Public IPv4 address.<br>• Demonstrated the **EC2 Instance Lifecycle**: **Stop** (EBS root volume data persists), **Start** (public IPv4 address *can change*), and **Terminate** (resource deletion). |
| **ITBIN-2313-0137** | **Cost Management, Scaling & Cleanup** | • Selected the **On-Demand** purchasing option for unpredictable traffic without long-term commitments.<br>• Configured **AWS Billing Alerts / Budgets** (low threshold, e.g., USD 5) and prepared the **monthly EC2 cost estimate**.<br>• Explained how **Auto Scaling + Load Balancer** handle Results Day traffic surges and scale down afterward.<br>• Executed **final resource cleanup** (terminating EC2 instances and removing unused Security Groups / Key Pairs so zero running instances remain). |

---

## ☁️ AWS Cloud Architecture (Scalable Design)

School exam portals experience extreme traffic bursts: quiet for most of the term, then hit by thousands of students, parents, and teachers at the exact moment results go live. To guarantee speed and availability under both conditions without overpaying during idle periods, the portal is designed around an elastic AWS architecture:

![School Exam-Results Portal – AWS Architecture (Scalable Design)](./Scalable%20School%20Results%20AWS%20Architecture.png)

### 📈 Traffic Behaviour

| Traffic Profile | Expected Load | Infrastructure Behaviour |
| :--- | :--- | :--- |
| **Normal Days (Low Traffic)** | ~10 – 100 users | Runs cost-effectively on a single (or minimal) EC2 instance inside the Auto Scaling Group. |
| **Results Day (High Traffic)** | ~Thousands of concurrent users | Auto Scaling automatically launches additional EC2 instances behind the Load Balancer to absorb the surge seamlessly. |

### 🔄 Request Flow

1. **Users (Students / Parents):** Access the portal from mobile phones, tablets, or desktop browsers.
2. **Internet:** Requests enter AWS in the configured **AWS Region** (e.g., `ap-southeast-1`) inside an isolated **VPC** (`10.0.0.0/16`).
3. **Application Load Balancer (ALB):** Acts as the single entry point, performs health checks, and distributes incoming requests evenly across healthy backend instances.
4. **EC2 Instances (Auto Scaling Group):** Instances running **Amazon Linux 2023 + Apache** serve the exam-results web application and scale out/in automatically based on traffic demand.
5. **Amazon EBS (Root Volume):** Provides persistent block storage for the operating system and application data so data persists even if instances are replaced.

### 🧩 Key AWS Components

| Component | Role in the Architecture |
| :--- | :--- |
| **VPC (`10.0.0.0/16`)** | Isolated virtual private network housing the Load Balancer, EC2 Auto Scaling Group, and storage resources. |
| **Application Load Balancer (ALB)** | Distributes incoming HTTP/HTTPS requests across multiple EC2 instances and routes traffic away from unhealthy targets. |
| **Auto Scaling Group (ASG)** | Dynamically increases or decreases the number of EC2 instances based on CPU/request demand between normal days and Results Day. |
| **Amazon EC2** | Compute instances running **Amazon Linux 2023 + Apache** (`httpd`) that host and serve the exam-results portal. |
| **Amazon EBS (Root Volume)** | Persistent storage attached to EC2 instances for the OS, web server configuration, and application files. |

### ✅ Architecture & Security Benefits

- **Scalable:** Handles sudden Results Day traffic spikes automatically without manual intervention.
- **Highly Available:** Traffic is balanced across multiple EC2 instances; unhealthy nodes are automatically replaced.
- **Cost-Effective:** Runs minimum capacity during normal low-traffic days and scales up only when needed.
- **Reliable:** OS and application data remain intact on **Amazon EBS** even when instances are cycled or replaced.
- **Secure:** Network access is locked down with **Security Groups** (e.g., HTTP port `80` / HTTPS `443` open to users, SSH port `22` restricted to specific administrator IPs, and EC2 instances accepting web traffic from the ALB).

---

## ✨ Portal Features & Pages

### 1. [`index.html`](index.html) — Official Portal Home
- **Hero & Quick Guide:** Direct entry point to the results lookup page with a concise 3-step guide for students and parents.
- **Official Notices & Deadlines:** Dynamically rendered announcement cards (`Live Now`, `Deadline`, `Support`) from [`data/results.json`](data/results.json).
- **Exam Calendar Timeline:** Chronological 2026–2027 schedule of result releases, re-scrutiny deadlines, parent–teacher consultations, and mock exams.
- **Accessible FAQ Accordion:** Keyboard-navigable (`ArrowUp` / `ArrowDown`, `Enter` / `Space`) answers covering index numbers, missing verification details, grading bands, and re-scrutiny requests.

### 2. [`check-results.html`](check-results.html) — Result Lookup & Transcript
- **Smart Lookup Form:** Supports Exam Type (`Term 1`, `Mid-Term`, `Term 2`, `Term 3`, `Annual Final`, `Mock Board`), Academic Year (`2024`–`2026`), Index Number sanitization (`BCC-YYYY-NNNN`), optional verification toggle (**Date of Birth** or **4-digit PIN**), and an authorization confirmation check.
- **Friendly UX States:** Animated loading skeletons, unpublished/archived exam notices with expected release dates, verification mismatch alerts, and client-side demo rate-limiting (`12` lookups per `60` seconds).
- **Executive Transcript Summary:**
  - **5 KPI Tiles:** Total Marks, Overall Average (with animated count-up & term-over-term delta), GPA, Class Rank, and Overall Status badge.
  - **Previous Exam Comparison Strip:** Highlights overall average change and top 3 subject mark deltas compared to the prior exam.
  - **Responsive Subject Breakdown:** Detailed marks, inline progress bars, grades, term trends, and teacher remarks (renders as a clean table on desktop and stacked cards below `640px`).
  - **Zero-Dependency SVG Visualizations:** Horizontal subject marks bar chart (including a dashed `40% Pass` threshold line) and domain average progress rings.
  - **Guidance & Export:** Class Teacher & Principal remarks, conditional study-clinic next steps for `W`/`S` outcomes, **Print / Save as PDF** (`@media print` layout), and **privacy-safe link sharing** (shares only exam & year, never student PII).

### 3. Accessibility & Visual Design
- **WCAG 2.2 AA Focus:** Skip-to-content link, visible `:focus-visible` rings, `aria-live="polite"` result announcements, semantic badges always paired with icons + text, and full `prefers-reduced-motion` support.
- **Light & Dark Themes:** System theme detection with `localStorage` persistence (`bcc_portal_theme`) and flash-free pre-paint initialization.

---

## 📁 Project Structure

```text
school-exam-results-portal/
├── index.html                                    # Home page (hero, notices, exam calendar, FAQs)
├── check-results.html                            # Results lookup form, state cards, transcript & charts
├── js/
│   └── app.js                                    # Theme, navigation, validation, lookup adapter, SVG charts
├── styles/
│   ├── tokens.css                                # Design tokens (palette, dark mode, 8px spacing, typography)
│   └── main.css                                  # Custom surfaces, glassmorphism, charts, responsive table & print CSS
├── data/
│   └── results.json                              # Mock school metadata, grading scale, calendar & student records
├── Scalable School Results AWS Architecture.png  # AWS scalable architecture diagram
└── README.md                                     # Project documentation
```

---

## 🚀 Getting Started (Run Locally)

Because [`js/app.js`](js/app.js) loads [`data/results.json`](data/results.json) via `fetch()`, opening the HTML files directly with `file://` will be blocked by browser CORS policies. Serve the repository using any static HTTP server:

```bash
git clone https://github.com/sachilz/school-exam-results-portal.git
cd school-exam-results-portal
python -m http.server 8080
```

Then open **`http://localhost:8080`** in your browser.

*(Alternatives: `npx serve .` on Node.js, or the VS Code **Live Server** extension.)*

---

## 🖥️ Deploying on Amazon Linux 2023 + Apache (EC2)

On each EC2 instance (or inside your Golden AMI / EC2 Launch Template for the **Auto Scaling Group**):

```bash
# 1. Install and start Apache (httpd) on Amazon Linux 2023
sudo dnf update -y
sudo dnf install -y httpd git
sudo systemctl enable --now httpd

# 2. Deploy the portal files to Apache's document root
sudo rm -rf /var/www/html/*
sudo git clone https://github.com/sachilz/school-exam-results-portal.git /var/www/html

# 3. Ensure readable permissions for Apache
sudo chown -R apache:apache /var/www/html
sudo chmod -R 755 /var/www/html
```

Configure the **Application Load Balancer** target group health check to poll `/index.html` (expecting HTTP `200`) and attach the target group to your **Auto Scaling Group** with CPU or ALB Request-Count scaling policies.

---

## 🧪 Sample Student Records (Testing Guide)

The mock dataset in [`data/results.json`](data/results.json) includes **5 sample students** with records across **3 published 2026 exams**: `Term 1` (`term-1`), `Mid-Term` (`mid-term`), and `Term 2` (`term-2`).

| Index Number | Student Name | Class | Scenario Demonstrated | Optional DOB | Optional PIN |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BCC-2026-1042` | Amaya Perera | Grade 10-A | **Distinction + Upward Trend** (Rank 7 → 5 → 3) | `2011-05-14` | `4821` |
| `BCC-2026-1088` | Liam Fernando | Grade 11-B | **Consistent Pass / Credit** across 3 exams | `2010-09-22` | `3190` |
| `BCC-2026-1105` | Kavindu Silva | Grade 9-C | **Needs Support / Fail State** with warm next steps | `2012-03-08` | `7742` |
| `BCC-2026-1156` | Zainab Hassan | Grade 12-Science | **Major Improvement** (Needs Support → Merit → Credit) | `2009-11-03` | `5519` |
| `BCC-2026-1201` | Noah Jayawardena | Grade 10-B | **Mixed Strengths** (Arts/Languages A, Physics recovery) | `2011-08-19` | `6094` |

### Edge-Case Test Scenarios
- **Unpublished / Archived Exam State:** Select `Term 3`, `Annual Final`, or `Mock Board` for `2026` (or any exam in `2025` / `2024`).
- **Verification Mismatch State:** Enter a valid index number with a mismatched DOB or 4-digit PIN.
- **Validation & Rate Limiting:** Submit an invalid index format (must match `[A-Z]{2,5}-YYYY-NNNN`) or exceed 12 searches within 60 seconds.

---

## 📊 Grading Scale

Defined in [`data/results.json`](data/results.json) and `GRADE_BANDS` inside [`js/app.js`](js/app.js):

| Grade | Marks Range | GPA | Label | Description |
| :--- | :--- | :--- | :--- | :--- |
| **A** | `75 – 100` | `4.0` | Distinction | Outstanding mastery of subject concepts and application. |
| **B** | `65 – 74` | `3.3` | Credit | Strong understanding with consistent analytical accuracy. |
| **C** | `50 – 64` | `2.5` | Merit Pass | Satisfactory grasp of core curriculum standards. |
| **S** | `40 – 49` | `1.7` | Conditional Pass | Basic foundation met; targeted revision recommended. |
| **W** | `0 – 39` | `0.0` | Needs Support | Additional guided practice and teacher support scheduled. |

---

## 🔐 Connecting a Real Backend API (Production Security)

> [!CAUTION]
> **Never deploy `data/results.json` with real student records to production.** Shipping all student rows in a static JSON file allows anyone to download and enumerate every student's marks and personal data.

To integrate a secure production backend (e.g., behind your **Application Load Balancer**):
1. Remove student rows from [`data/results.json`](data/results.json) (keep only non-sensitive school info, grading scale, announcements, and calendar, or serve those from an API).
2. Open [`js/app.js`](js/app.js) and replace `lookupStudentResult({ examType, academicYear, indexNumber, dob, pin })` with an **HTTPS `POST`** request to your backend endpoint (e.g., `/api/results/lookup`).
3. Enforce **DOB/PIN verification**, **CAPTCHA token validation**, and **authoritative rate limiting** on the server so only the single verified student's transcript is returned.

---

## 🎨 Customization

- **Brand Colors, Fonts, Radii & Dark Mode:** Edit CSS custom properties in [`styles/tokens.css`](styles/tokens.css) (`--color-primary`, `--color-accent`, `--color-gold`, `--bg-page`, etc.).
- **School Identity & Contact Details:** Update the header/footer in [`index.html`](index.html) and [`check-results.html`](check-results.html), plus the `school` object in [`data/results.json`](data/results.json).
- **College Crest / Logo:** Replace the inline `<svg>` shield emblem in [`index.html`](index.html) and [`check-results.html`](check-results.html).
- **Notices, Calendar & Grading Scale:** Edit `announcements`, `calendar`, and `gradingScale` in [`data/results.json`](data/results.json).
