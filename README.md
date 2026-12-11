# MobileLabPro — ACA31012 Mobile Application Development Lab

An enterprise-grade, anti-cheating Android Studio Online Laboratory, Live Emulator, Rubric Evaluation, and Automated Examination Platform built for **ACA31012 — Mobile Application Development Lab** at **Hindustan Institute of Technology and Science (Deemed to be University)**.

---

## Table of Contents
1. [Architecture Overview](#1-architecture-overview)
2. [Three-Portal Routing Structure](#2-three-portal-routing-structure)
3. [Complete End-to-End Execution Flow](#3-complete-end-to-end-execution-flow)
   - [A. Course Coordinator Workflow (`/#/coordinator`)](#a-course-coordinator-workflow-coordinator)
   - [B. Faculty Management Workflow (`/#/faculty`)](#b-faculty-management-workflow-faculty)
   - [C. Student IDE & Examination Workflow (`/#/student`)](#c-student-ide--examination-workflow-student)
   - [D. Multi-Docker Round-Robin Load Balancing & Dual-Engine Execution](#d-multi-docker-round-robin-load-balancing--dual-engine-execution)
   - [E. Anti-Cheating, Mail ID & Multi-Student Proxy Detection](#e-anti-cheating-mail-id--multi-student-proxy-detection)
   - [F. Practical Lab Record (PDF) & Emulator Output Screenshots](#f-practical-lab-record-pdf--emulator-output-screenshots)
4. [Environment Variables & Round-Robin Configuration](#4-environment-variables--round-robin-configuration)
5. [Database Schema Reference (11 Google Sheet Tabs)](#5-database-schema-reference-11-google-sheet-tabs)
6. [Deployment Guide](#6-deployment-guide)
   - [Step 1: Deploy Docker Execution Runners (Render / Round-Robin Pool)](#step-1-deploy-docker-execution-runners-render--round-robin-pool)
   - [Step 2: Set Up Database & Deploy Google Apps Script (`apps_script/Code.gs`)](#step-2-set-up-database--deploy-google-apps-script-apps_scriptcodegs)
   - [Step 3: Deploy Frontend to GitHub Pages](#step-3-deploy-frontend-to-github-pages)
7. [Directory Structure](#7-directory-structure)

---

## 1. Architecture Overview

```
                                  +------------------------------------------+
                                  |         GitHub Pages / Static Host       |
                                  |       React 19 + Vite + Tailwind CSS     |
                                  +------------------------------------------+
                                     /                  |                  \
                     /#/coordinator /      /#/faculty   |                   \  /#/student
                                   v                    v                    v
      +----------------------------+   +---------------------------+   +---------------------------+
      | Course Coordinator Portal  |   | Faculty Management Portal |   | Student Android Studio IDE|
      | - Default Login + Pwd Chg  |   | - Section & Batch Scoped  |   | - Multi-file XML/Java/Kt  |
      | - Forgot Pwd (Email OTP)   |   | - ESE Practical Mode      |   | - Live Pixel 8 Emulator   |
      | - Add / Edit Course        |   | - Rubric Evaluations      |   | - Public/Hidden Evaluator |
      |   Handlers (Sec & Batch)   |   | - Submissions & Proxy Hub |   | - Cloud Drafts & PDF Shot |
      +----------------------------+   +---------------------------+   +---------------------------+
                                     \                  |                  /
                                      \                 v                 /
                              +----------------------------------------------------+
                              |            Environment Variable Bridge             |
                              +----------------------------------------------------+
                                      |                                    |
                    VITE_APPS_SCRIPT_URL |                                    | VITE_RENDER_SERVICE_URL
                                         v                                    | (1 or Multiple URLs)
                     +-----------------------+                                v
                     |  Google Apps Script   |             +-----------------------------------+
                     |  (Headless REST API)  |             |  Client Round-Robin Load Balancer |
                     |  - Faculty (Sec/Batch)|             |  Rotates every run across N nodes |
                     |  - Students(Sec/Batch)|             +-----------------------------------+
                     |  - Exercises          |               /          |           |          \
                     |  - Drafts (Cross-Dev) |              v           v           v           v
                     |  - LoginAudit         |         +--------+  +--------+  +--------+  +--------+
                     |  - Submissions        |         |Docker 1|  |Docker 2|  |Docker 3|  |Docker N|
                     |  - Violations         |         |JDK17+Kt|  |JDK17+Kt|  |JDK17+Kt|  |JDK17+Kt|
                     |  - Evaluations        |         +--------+  +--------+  +--------+  +--------+
                     |  - CoordinatorAuth    |              \           |           |          /
                     |  - ExamConfig         |               v          v           v         v
                     |  - RubricTemplates    |             +-----------------------------------+
                     +-----------------------+             |   Built-in Browser Fallback Engine|
                                                           |   (Zero-Latency Local Execution)  |
                                                           +-----------------------------------+
```

---

## 2. Three-Portal Routing Structure

The application enforces strict route isolation through client-side hash routing (`window.location.hash`):

| Portal | Direct Access URL | Target Audience | Permissions / Capabilities |
|---|---|---|---|
| **Student Portal** | `https://<host>/#/student` | Enrolled Students | Login with Official Email + RegNo (silent Device ID + optional Google account audit), multi-file Android XML/Java/Kotlin IDE, **Live Pixel 8 Emulator** with **Attach Shot / Save PNG**, Google Sheet Drafts sync, Public Run, Final Submit, Paste & Fullscreen Guards. Automatically scopes exercises to the student's assigned **Section** (`A/B/C`) and **Batch** (`A/B`), and switches between **Lab Exercises** and **ESE Practical** questions when Faculty enables **ESE Exam Mode**. |
| **Faculty Portal** | `https://<host>/#/faculty` | Course Teachers | Login with Official Faculty Email authorized in the `Faculty` sheet, **Section & Batch** filtering matching assigned classes, **ESE Practical Mode ON/OFF** live switch, customizable **Dynamic Rubrics (`LAB` & `ESE`)**, Question Bank (`LAB` & `ESE`), Auto-Evaluate Pending, Submissions Hub, Multi-Student Proxy & Anti-Cheating Monitor, Dynamic Marksheet CSV Exports. |
| **Course Coordinator Portal** | `https://<host>/#/coordinator` | Course Coordinators | Login with Username/Password (`coordinator` / `Admin@123` default), first-login Change Password + Official Email setup, Email OTP Forgot Password recovery, Add & Edit Course Handlers (`Email`, `Name`, `Department`, `Section`, `Batch`) in the `Faculty` sheet. |

---

## 3. Complete End-to-End Execution Flow

### A. Course Coordinator Workflow (`/#/coordinator`)
1. **Default Sign-In & First-Time Password Change**:
   - Navigate to `/#/coordinator`.
   - First-time default credentials (stored hashed with SHA-256 in the `CoordinatorAuth` tab):
     - **Username**: `coordinator`
     - **Password**: `Admin@123`
   - Upon first login, the dashboard prompts the Coordinator to **Change Default Password** and register an **Official Email ID** for OTP recovery.
2. **Forgot Password via Official Email OTP**:
   - Click **Forgot Password?** on the Coordinator login screen.
   - Enter the Official Email ID -> Apps Script generates a 10-minute 6-digit OTP in `CoordinatorAuth` and sends it via `MailApp.sendEmail`.
   - Verify the 6-digit OTP and save a new password.
3. **Add & Edit Course Teachers (Handlers) with Section & Batch**:
   - Enter **Email**, **Name**, **Department**, **Section** (`ALL`, `A`, `B`, `C`), and **Batch** (`ALL`, `A`, `B`) and click **Add Course Handler** to save directly to the `Faculty` tab in Google Sheets.
   - Click **Edit User** on any row to modify teacher details or reassigned sections/batches and persist back to the exact row.

---

### B. Faculty Management Workflow (`/#/faculty`)
1. **Access Faculty Portal**:
   - Faculty navigates to `/#/faculty` and authenticates via institutional email matching the `Faculty` sheet tab.
   - Faculty automatically sees **only the Students, Submissions, Evaluations, Violations, and Exercises** matching their assigned `Section` and `Batch` (or all if set to `ALL`).
2. **ESE Practical Mode Toggle (`ExamConfig` tab)**:
   - Toggle **ESE Practical Mode ON / OFF** and customize the exam title from the top banner.
   - When **ESE Mode is ON**, students see **only `ESE` questions** scoped to their Section/Batch.
   - When **ESE Mode is OFF**, students see regular **`LAB` exercises** and the **Generate Lab Record (PDF)** workflow.
3. **Question Bank (`LAB` & `ESE`)**:
   - Click **Add Lab Exercise** or **Add ESE Question** and configure Assessment Type (`LAB` | `ESE`), Section (`ALL`/`A`/`B`/`C`), Batch (`ALL`/`A`/`B`), Title, Aim, Algorithm, Description, Category, Difficulty (`Easy`, `Medium`, `Hard`), Open/Close Time, Public Test Case, Private Hidden Test Case, and multi-file Android Starter Code (`activity_main.xml`, `MainActivity.java`/`.kt`, etc.).
   - Saves/updates directly in the Google Sheet `Exercises` tab (`POST/GET action=saveExercise`).
4. **Dynamic Rubric Builder & Separate `LAB` / `ESE` Evaluations**:
   - Switch between **Lab Exercise Evaluations (`LAB`)** and **ESE Practical Evaluations (`ESE`)**.
   - Click **Configure Rubrics (LAB & ESE)** to customize criterion labels, descriptions, max marks, and auto-scoring rules (`CODE_IMPLEMENTATION`, `OUTPUT_TESTS`, `DOCUMENTATION`, `MANUAL`) saved in `RubricTemplates`.
   - Default templates: **LAB (10 Marks)** (`Concept 5 + Naming 1 + Documentation 1 + Output 3`) and **ESE (50 Marks)** (`Algorithm 10 + Implementation 20 + Execution 15 + Viva 5`).
5. **Submissions & Proctoring Auditing**:
   - **Submissions Hub**: Inspect submitted multi-file XML/Java/Kotlin code, test outputs, and identity audit badges (`Mail ID` & `Device ID`).
   - **Anti-Cheating, Mail ID & Proxy Monitor**: View the **Student Mail ID & Device Login Audit** table plus paste/fullscreen violations and export CSV reports.

---

### C. Student IDE & Examination Workflow (`/#/student`)
1. **Verify Credentials & Silent Device / Google Account Audit**:
   - Student enters **Official University Email** and **Registration Number** (verified against the `Students` sheet tab, returning their assigned `Section` and `Batch`).
   - Behind the scenes, the client attaches a persistent **Device ID** (`DEV-XXXXXX-XXXX`) and optional Google OAuth email (`VITE_GOOGLE_CLIENT_ID`), logging into `LoginAudit` and flagging shared devices/accounts.
2. **Sheet-Only Scheduled Questions & Cross-Device Auto-Save**:
   - On page load or sign-in, Scheduled Questions load **strictly from Google Sheets** (no hardcoded sample solutions are preloaded), filtered cleanly to the student's `Section` and `Batch`.
   - Students edit multiple Android project tabs (`activity_main.xml`, `activity_main(land).xml`, `MainActivity.java`, `SecondActivity.kt`, `InputFragment.kt`, `ResultFragment.kt`, `Main_Menu.xml`) or add new files.
   - Interactive **Pixel 8 Live Emulator** previews XML widgets, Portrait/Landscape layouts, Toast messages, AlertDialogs, Fragments, Multi-Activity Intent transitions, and DatePickerDialogs in real time.
   - Code drafts auto-save both locally (`localStorage` + `sessionStorage`) and across devices in the Google Sheet **`Drafts`** tab (`Save Draft` / `Sync Sheet Drafts` / `beforeunload` beacon).
3. **Run, Submit & Grading Matrix**:
   - Clicking **Run Public Tests** (or **Custom Input: ON**) runs XML validation + Java/Kotlin compilation via the Round-Robin Docker pool and displays formatted `Expected Output` vs `Your Output`.
   - Clicking **Submit Code** evaluates both public and hidden test cases:
     - Both Passed: **100 / 100** (`ALL TEST CASES PASSED`)
     - One Passed: **50 / 100** (`PARTIAL PASS`)
     - Time Limit Exceeded: **0 / 100** (`TIME LIMIT EXCEEDED`)
     - None Passed / Compile Error: **0 / 100** (`FAILED` / `COMPILATION ERROR`)

---

### D. Multi-Docker Round-Robin Load Balancing & Dual-Engine Execution

To support full 60-student lab sessions and large 200-student practical exams without single-container bottlenecks or free-tier sleep failures, both `AndroidRunnerService` and `JavaRunnerService` implement a **Client-Side Round-Robin Load Balancer + Automatic Failover Pipeline**:

1. **Multi-Endpoint Round-Robin Pool (`VITE_RENDER_SERVICE_URL`)**:
   - You can supply **one or multiple** Render/Docker runner URLs in `VITE_RENDER_SERVICE_URL`, separated by commas (`,`), semicolons (`;`), or newlines:
     ```env
     VITE_RENDER_SERVICE_URL=https://runner-1.onrender.com/execute,https://runner-2.onrender.com/execute,https://runner-3.onrender.com/execute,https://runner-4.onrender.com/execute
     ```
   - Each execution increments a round-robin counter (`startIndex = dockerCallCount++ % endpointsList.length`) and rotates the endpoint order so student requests distribute evenly across all active Docker instances (`~15 students per Docker` in a 60-student session with 4 Dockers).

2. **Automatic Failover & 12-Second Timeout Protection**:
   - Each container request uses an `AbortController` with a **12-second timeout**.
   - If the selected Docker container is sleeping, busy, unreachable, returns HTTP `5xx`, or reports a container environment/XML-parser mismatch (e.g., missing compiler in PATH, shell expansion issue, or missing AndroidX shim), the client automatically rotates to the **next healthy Docker instance** in the pool.
   - If all remote Docker instances fail or time out, execution falls back seamlessly to the **Built-in Browser Android/Java Engine** (~12–20 ms local execution) so students are never blocked.

3. **Container Internals (`java-runner/`)**:
   - Built on `eclipse-temurin:17-jdk-jammy` + `kotlinc 2.0.21` + `libxml2-utils` (`xmllint`).
   - Validates XML tag balance via a quote-aware scanner (`scanXmlTags` in `server.js` + `androidProject.ts`), generates Android SDK shim classes (`Activity`, `AppCompatActivity`, `Fragment`, `Intent`, `Bundle`, `AlertDialog`, `RadioGroup`, `Toast`, `R.java`), and runs an explicit sandboxed `_run.sh` script inside a non-root `sandbox` user (`SimpleQueue` concurrency `1`, `5s` runtime timeout).

4. **Scaling & Capacity Guide**:
   - **60 Students (Normal Lab Session) with 4 Dockers**: Handles comfortably (~15 students per Docker; ~0.5–1 compile/sec overall). Pre-ping all 4 `/health` endpoints ~2 minutes before lab starts so containers aren't cold-sleeping on Render's free tier.
   - **200 Students (Peak / ESE Exam) with 4 Dockers**: Each container compiles ~1 request every ~2 seconds (`~30 runs/min` per Docker = `~120 runs/min` across 4 Dockers). Excess burst traffic exceeding the 12s queue automatically fails over to the client-side built-in engine (unlimited concurrency). For Google Apps Script (`~30` simultaneous request limit), have students log in 5–10 minutes prior to the exam start.

---

### E. Anti-Cheating, Mail ID & Multi-Student Proxy Detection

1. **Clipboard & Fullscreen Proctoring**:
   - **Clipboard Paste Interception** (`PASTE`, Severity: `High`): Paste inside the IDE code editor is blocked and logged to the `Violations` sheet.
   - **Fullscreen Enforcer** (`FULLSCREEN_EXIT`, Severity: `Medium`): Exiting fullscreen during active sessions logs a violation.
2. **Silent Device & Verified Google Account Proxy Monitoring**:
   - The browser silently attaches a persistent **Device ID** (`DEV-...`) and optional Google OAuth email (`VITE_GOOGLE_CLIENT_ID`).
   - Every login (`LoginAudit`), code submission (`Submissions`), violation (`Violations`), and lab record submission (`Evaluations`) cross-checks whether that `Device ID` or captured Google `Mail ID` appears under **more than one Registration Number**, immediately flagging **`FLAGGED: MULTI-STUDENT PROXY`** for faculty review.

---

### F. Practical Lab Record (PDF) & Emulator Output Screenshots

During regular Lab Mode, students click **Generate Lab Record (PDF)** and complete the 3-section workflow:
1. **Section 1 — Preview, Hindustan Logo & Emulator Output Screenshots**:
   - Embed the official **HITS Logo** (`HITS_LOGO_2025.jpg`) on Page 1.
   - Preview all A4 pages (**Page 1: Title Page**, **Page 2: Bonafide Certificate**, **Page 3: INDEX Table** with `Faculty Sign` column, and **Pages 4+: Experiment Sheets** with editable Procedures, Multi-File Source Code, Text Output, and Visual **Android Emulator Output Screenshots**).
   - **Emulator Screenshots** are enabled by default and work in three ways:
     1. **Auto-Rendered Live Preview**: Every experiment automatically renders a print-ready Pixel emulator screen populated from its XML layout, `publicInput`, and execution output (`TextView`, `Toast`, `AlertDialog`, `SecondActivity`, `ResultFragment`, or `Personal Details`).
     2. **Attach Shot from Live Emulator**: While running their app in the Android Live Emulator, students can click **Attach Shot** (or **Download PNG**) to save an exact 2x PNG snapshot of their live interactive state directly into that experiment's Lab Record.
     3. **Custom PNG Upload**: Students can also upload an Android Studio / physical device screenshot directly inside the Lab Record modal.
2. **Section 2 — Submit Record to Faculty**:
   - Submit the Lab Record to the Google Sheet (`Evaluations` tab) for Faculty rubric grading.
3. **Section 3 — Download & Print Official PDF**:
   - Unlocks automatically once Faculty approves the evaluation, printing clean A4 pages with exact print-color preservation.

---

## 4. Environment Variables & Round-Robin Configuration

Configure endpoints via environment variables at build time (no secrets hardcoded in client UI):

| Variable Name | Description | Example Value |
|---|---|---|
| `VITE_APPS_SCRIPT_URL` | Google Apps Script Web App URL ending in `/exec` | `https://script.google.com/macros/s/AKfycbx.../exec` |
| `VITE_RENDER_SERVICE_URL` | Single Docker URL **or** comma/newline-separated pool of Render Docker runner URLs for **Round-Robin Load Balancing** | `https://docker1.onrender.com/execute,https://docker2.onrender.com/execute,https://docker3.onrender.com/execute,https://docker4.onrender.com/execute` |
| `VITE_API_SECRET` | Secret key matching `API_SECRET` on all Render Docker runners (`x-api-key`) | `MY_SECURE_LAB_KEY_123` |
| `VITE_GOOGLE_CLIENT_ID` | *(Optional)* Google OAuth 2.0 Web Client ID to automatically read verified Gmail from the student's device | `1234567890-abc.apps.googleusercontent.com` |

- **Local Development**: `/.env` (copy from `/.env.example`)
- **GitHub Pages Build**: **Repository Settings > Secrets and variables > Actions > Variables**

---

## 5. Database Schema Reference (11 Google Sheet Tabs)

Run **`setupAllSheets()`** inside Google Apps Script to auto-create all **11 tabs** with Plain Text (`@`) formatting (or import the CSV templates in `/public/` and `/docs/`):

### Tab 1: `Faculty`
| Col | Header | Description |
|---|---|---|
| A | `Email` | Faculty institutional email (`@hindustanuniv.ac.in`) |
| B | `Name` | Faculty Full Name |
| C | `Department` | Department Name |
| D | `Section` | Assigned Section (`ALL`, `A`, `B`, `C`) |
| E | `Batch` | Assigned Batch (`ALL`, `A`, `B`) |

### Tab 2: `Students`
| Col | Header | Description |
|---|---|---|
| A | `Email` | Official student email (`@student.hindustanuniv.ac.in`) |
| B | `RegNo` | Student Registration Number (e.g., `2411001`) |
| C | `Name` | Student Full Name |
| D | `Department` | Department Name |
| E | `Section` | Student Section (`A`, `B`, `C`) |
| F | `Batch` | Student Batch (`A`, `B`) |

### Tab 3: `Exercises`
| Col | Header | Description |
|---|---|---|
| A | `Exercise ID` | Unique ID (e.g., `EX_1`, `ESE_1`) |
| B | `Title` | Problem Title |
| C | `Description` | Problem statement & constraints |
| D | `Open Time` | ISO start datetime (`2026-01-01T00:00`) |
| E | `Close Time` | ISO expiry datetime (`2027-12-31T23:59`) |
| F | `Public Input` | Public test input (line-by-line widget values / `BACK`) |
| G | `Public Output` | Expected public emulator output (`Sum: 40`, `Toast: BCA`, etc.) |
| H | `Private Input` | Hidden grading input |
| I | `Private Output` | Expected hidden emulator output |
| J | `Starter Code` | Multi-file Android starter template (`// === FILE: ... ===`) |
| K | `Category` | Topic category (e.g., `Android UI & Events`, `Multi-Activity`) |
| L | `Difficulty` | `Easy` \| `Medium` \| `Hard` |
| M | `Assessment Type` | `LAB` \| `ESE` |
| N | `Aim` | Experiment Aim for Lab Record PDF |
| O | `Algorithm` | Default Algorithm/Procedure steps for Lab Record PDF |
| P | `Section` | Target Section (`ALL`, `A`, `B`, `C`) |
| Q | `Batch` | Target Batch (`ALL`, `A`, `B`) |

### Tab 4: `LoginAudit` *(Mail ID & Multi-Student Proxy Tracking)*
| Col | Header | Description |
|---|---|---|
| A | `Timestamp` | ISO timestamp of login |
| B | `Official Email` | University email used to authenticate |
| C | `Reg No` | Student Registration Number |
| D | `Student Name` | Verified student name |
| E | `Recorded Mail ID` | Verified Google account email captured via `VITE_GOOGLE_CLIENT_ID` |
| F | `Device ID` | Persistent browser/device identifier (`DEV-...`) |
| G | `Other RegNos Used` | Comma-separated RegNos that shared this Mail ID or Device ID |
| H | `Multi-Student Status` | `CLEAR` or `FLAGGED: MULTI-STUDENT PROXY` |

### Tab 5: `Submissions`
| Col | Header | Description |
|---|---|---|
| A | `Timestamp` | Submission timestamp |
| B | `Official Email` | Official student university email |
| C | `Recorded Mail ID` | Student's Personal Mail ID (Gmail) |
| D | `Reg No` | Student Registration Number |
| E | `Student Name` | Student Full Name |
| F | `Exercise ID` | Exercise identifier |
| G | `Exercise Title` | Problem title |
| H | `Status` | `ALL TEST CASES PASSED` \| `PARTIAL PASS` \| `FAILED` \| `COMPILATION ERROR` |
| I | `Score` | Numeric score (`0`, `50`, `100`) |
| J | `Device ID` | Browser/Device identifier |
| K | `Multi-Student Flag` | `CLEAR` or `FLAGGED: Shared Mail ID / Device...` |
| L | `Source Code` | Full submitted multi-file Android source |
| M | `Assessment Type` | `LAB` \| `ESE` |

### Tab 6: `Violations`
| Col | Header | Description |
|---|---|---|
| A | `Timestamp` | Incident timestamp |
| B | `Official Email` | Official student university email |
| C | `Recorded Mail ID` | Student's Personal Mail ID (Gmail) |
| D | `Reg No` | Registration Number |
| E | `Student Name` | Student Full Name |
| F | `Exercise ID` | Exercise identifier |
| G | `Violation Type` | `PASTE` \| `FULLSCREEN_EXIT` |
| H | `Details` | Intercepted action details |
| I | `Severity` | `high` \| `medium` \| `low` |
| J | `Device ID` | Browser/Device identifier |

### Tab 7: `Evaluations`
| Col | Header | Description |
|---|---|---|
| A | `Timestamp` | Last update timestamp |
| B | `Official Email` | Official student university email |
| C | `Recorded Mail ID` | Student's Personal Mail ID (Gmail) |
| D | `Reg No` | Registration Number |
| E | `Student Name` | Student Full Name |
| F | `Status` | `PENDING_EVALUATION` \| `EVALUATED_APPROVED` |
| G–J | `Concept (5)` .. `Output (3)` | Standard 10-mark LAB rubric columns |
| K | `Total Marks (10)` | Total rubric marks |
| L | `Violations Count` | Total logged violations |
| M | `Device ID` | Browser/Device identifier |
| N | `Multi-Student Flag` | `CLEAR` or `FLAGGED: Shared Mail ID / Device...` |
| O | `Faculty Remarks` | Evaluator remarks |
| P | `Evaluated By` | Faculty evaluator name |
| Q | `Assessment Type` | `LAB` \| `ESE` |
| R | `Rubric Details JSON` | Dynamic criterion breakdown & max total JSON |

### Tab 8: `Drafts` *(Cross-Device Auto-Save Code Persistence)*
| Col | Header | Description |
|---|---|---|
| A | `UpdatedAt` | ISO timestamp of last draft save |
| B | `StudentKey` | Composite key (`regNo` + `exerciseId`) |
| C | `Official Email` | Student official email |
| D | `Reg No` | Student Registration Number |
| E | `Exercise ID` | Exercise identifier |
| F | `Draft Code` | Latest saved multi-file XML/Java/Kotlin draft |

### Tab 9: `CoordinatorAuth` *(Course Coordinator Credentials & OTP Recovery)*
| Col | Header | Description |
|---|---|---|
| A | `Username` | Coordinator login username (default: `coordinator`) |
| B | `PasswordHash` | SHA-256 hash of password (default: SHA-256 of `Admin@123`) |
| C | `OfficialEmail` | Official email address used for Forgot Password OTP |
| D | `MustChangePassword` | `TRUE` on first setup; flips to `FALSE` after password update |
| E | `OtpCode` | Temporary 6-digit password-reset OTP |
| F | `OtpExpiry` | Epoch millisecond expiration (10-minute validity) |
| G | `UpdatedAt` | ISO timestamp of last update |

### Tab 10: `ExamConfig` *(Live ESE Practical Mode Switch)*
| Col | Header | Description |
|---|---|---|
| A | `ConfigKey` | `ESE_MODE` \| `ESE_TITLE` |
| B | `ConfigValue` | `FALSE`/`TRUE` or Custom Exam Title string |
| C | `UpdatedBy` | Faculty admin who updated the setting |
| D | `UpdatedAt` | ISO timestamp of update |

### Tab 11: `RubricTemplates` *(Custom Dynamic Rubrics for LAB & ESE)*
| Col | Header | Description |
|---|---|---|
| A | `AssessmentType` | `LAB` \| `ESE` |
| B | `CriterionId` | Criterion key identifier |
| C | `Label` | Display criterion title |
| D | `Description` | Evaluation expectation description |
| E | `MaxMarks` | Numeric max marks for criterion |
| F | `AutoRule` | `CODE_IMPLEMENTATION` \| `OUTPUT_TESTS` \| `DOCUMENTATION` \| `MANUAL` |
| G | `DisplayOrder` | Display sort order |

---

## 6. Deployment Guide

### Step 1: Deploy Docker Execution Runners (Render / Round-Robin Pool)
1. Ensure `java-runner/` contains `Dockerfile` (`FROM eclipse-temurin:17-jdk-jammy` + Kotlin 2.0.21 + `/usr/local/bin` JDK symlinks), `server.js`, and `package.json`.
2. In [Render Dashboard](https://dashboard.render.com/), create **1 to 4 Web Services** (**New + > Web Service**) pointing to the same repository:
   - **Runtime**: `Docker`
   - **Root Directory**: `java-runner`
   - **Instance Type**: `Free` (or `Starter` for zero cold-start latency)
3. Set the same Environment Variables on every Render runner:
   - `API_SECRET` = `MY_SECURE_LAB_KEY_123` (matching `VITE_API_SECRET`)
   - `PORT` = `3000`
4. Copy all deployed runner URLs ending in `/execute` as a comma-separated list in `VITE_RENDER_SERVICE_URL` to activate **Round-Robin Load Balancing + Automatic Failover**:
   ```env
   VITE_RENDER_SERVICE_URL=https://android-runner-1.onrender.com/execute,https://android-runner-2.onrender.com/execute,https://android-runner-3.onrender.com/execute,https://android-runner-4.onrender.com/execute
   ```
5. *(Recommended before lab/exam)*: Hit `GET /` or `GET /health` on each Render URL ~2 minutes prior to class (or set up a 5-minute uptime monitor) to wake free-tier instances and confirm `"javacEnabled": true` and `"kotlinEnabled": true`.

---

### Step 2: Set Up Database & Deploy Google Apps Script (`apps_script/Code.gs`)
1. Open Google Sheets and create/open your database spreadsheet.
2. Go to **Extensions > Apps Script**.
3. Replace everything in `Code.gs` with the full contents of **`apps_script/Code.gs`** and click **Save**.
4. Select **`setupAllSheets`** from the function dropdown and click **Run** once (**Review Permissions > Allow**) to create all **11 tabs** and authorize `MailApp.sendEmail` for Coordinator OTP recovery.
5. Deploy as a Web App:
   - First-time deploy: **Deploy > New deployment** > Type: **Web app** > Execute as: **Me** > Who has access: **Anyone** > **Deploy**.
   - Updating an existing Web App URL: **Deploy > Manage deployments > Edit (pencil icon) > Version: `New version` > Deploy** *(Critical: always pick **New version** so changes take effect!)*.
6. Copy the Web App URL ending in `/exec` into `VITE_APPS_SCRIPT_URL`.

---

### Step 3: Deploy Frontend to GitHub Pages
1. Configure `VITE_APPS_SCRIPT_URL`, `VITE_RENDER_SERVICE_URL` (single or comma-separated Round-Robin list), `VITE_API_SECRET`, and optionally `VITE_GOOGLE_CLIENT_ID` in **Settings > Secrets and variables > Actions > Variables** (and in `.env` for local runs).
2. Under **Settings > Pages > Build and deployment > Source**, select **GitHub Actions** (`.github/workflows/deploy.yml`).
3. Push to `main` (or trigger **Actions > Deploy to GitHub Pages > Run workflow**):
   - **Student Portal**: `https://<username>.github.io/<repo>/#/student`
   - **Faculty Portal**: `https://<username>.github.io/<repo>/#/faculty`
   - **Course Coordinator Portal**: `https://<username>.github.io/<repo>/#/coordinator`

---

## 7. Directory Structure

```
├── .github/
│   └── workflows/
│       └── deploy.yml                  # Automated GitHub Pages CI/CD workflow
├── apps_script/
│   └── Code.gs                         # Google Apps Script REST API (11 tabs, Section/Batch, Drafts, Rubrics)
├── java-runner/
│   ├── Dockerfile                      # Eclipse Temurin OpenJDK 17 + Kotlin 2.0.21 + libxml2-utils container
│   ├── package.json                    # Runner dependencies (express, cors)
│   └── server.js                       # Sandboxed Android & Java execution API + XML validator + Android shims
├── docs/                               # Pre-built CSV & Excel sheet templates
├── public/
│   ├── 404.html                        # SPA redirect router for GitHub Pages
│   ├── JavaLabPro_Database_Template.xls # Complete database workbook template
│   ├── *_Template.csv                  # Per-tab CSV import templates
│   ├── assets/aistudio/HITS_LOGO_2025_47293b08.jpg # Official downloadable HITS logo
│   └── hits_logo.svg
├── src/
│   ├── components/
│   │   ├── AuthModal.tsx               # Student & Faculty verification (with silent audit hooks)
│   │   ├── Header.tsx                  # Brand bar with portal indicator
│   │   ├── UserManualModal.tsx         # SOP documentation
│   │   ├── CoordinatorPortal/
│   │   │   ├── CoordinatorAuthCard.tsx # Coordinator Login + Forgot Password Email OTP
│   │   │   └── CoordinatorDashboard.tsx# Password Change + Course Handlers (Section & Batch)
│   │   ├── FacultyPortal/
│   │   │   ├── AntiCheatingCenter.tsx  # LoginAudit Proxy Monitor + Proctoring Violations
│   │   │   ├── ExerciseManager.tsx     # LAB & ESE Question Bank (Section & Batch scoped)
│   │   │   ├── ExportResultsModal.tsx
│   │   │   ├── FacultyDashboard.tsx    # ESE Practical Mode Toggle + Portal Tabs
│   │   │   ├── LabRecordEvaluations.tsx # LAB/ESE Rubric Builder + Evaluation Table
│   │   │   ├── RubricEvaluationModal.tsx # Dynamic Criterion Scoring Modal
│   │   │   ├── StudentRoster.tsx
│   │   │   └── SubmissionsHub.tsx
│   │   └── StudentPortal/
│   │       ├── AndroidEmulator.tsx     # Interactive Pixel 8 Live Emulator + PNG Screenshot Capture
│   │       ├── EmulatorOutputSnapshot.tsx # Print-ready Pixel emulator output preview for Lab Records
│   │       ├── LabRecordModal.tsx      # HITS Official Practical Lab Record PDF Generator
│   │       ├── StudentDashboard.tsx    # Section/Batch scoped LAB & ESE portal
│   │       └── StudentIDE.tsx          # Multi-file XML/Java/Kotlin IDE with Drafts & Proctoring Guards
│   ├── data/
│   │   └── mockData.ts                 # Reference types/fixtures (app loads strictly from Google Sheets)
│   ├── services/
│   │   ├── androidRunner.ts            # Multi-Docker Round-Robin Load Balancer + Failover + Built-in Engine
│   │   ├── javaRunner.ts               # Multi-Docker Round-Robin + Dual-engine Java runner
│   │   └── sheetService.ts             # Google Apps Script REST client
│   ├── types/
│   │   └── index.ts                    # TypeScript interfaces and domain models
│   ├── utils/
│   │   ├── androidProject.ts           # Quote-aware XML scanner, file parser & widget extractor
│   │   ├── deviceAudit.ts              # Silent Browser/Device ID & session proxy audit helper
│   │   ├── emulatorScreenshots.ts      # Canvas 2D PNG emulator exporter & local screenshot storage
│   │   ├── exportUtils.ts              # CSV and JSON assessment export engines
│   │   ├── googleAuth.ts               # Optional Google Identity Services device Gmail capture
│   │   └── rubricScoring.ts            # Shared dynamic LAB & ESE rubric scoring helpers
│   ├── App.tsx                         # Main layout, Sheet sync lifecycle, and route controller
│   ├── index.css                       # Tailwind CSS and A4 Print media styles
│   └── main.tsx                        # Entry point
├── .env.example                        # Sample environment variables reference
├── index.html                          # HTML5 entry with metadata
├── package.json                        # Project scripts and dependencies
├── tsconfig.json                       # TypeScript configuration
└── vite.config.ts                      # Vite build configuration
```
