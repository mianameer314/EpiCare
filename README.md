# EpiCare — AI-Powered Neurological & Epilepsy Care Platform

<div align="center">

![EpiCare Platform](https://img.shields.io/badge/EpiCare-Neurological%20AI%20Platform-0d9488?style=for-the-badge&logo=medscape&logoColor=white)
![Montage Standard](https://img.shields.io/badge/Montage-10--20%20Harmonized%20(19%20Leads)-6366f1?style=for-the-badge&logo=speedtest&logoColor=white)
![Neural Model](https://img.shields.io/badge/AI%20Engine-1D--CNN%20%2B%20BiLSTM%20ONNX-0284c7?style=for-the-badge&logo=onnx&logoColor=white)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.14-005571?style=for-the-badge&logo=fastapi&logoColor=white)
![React 18](https://img.shields.io/badge/Frontend-React%2018%20%7C%20Vite%20%7C%20TypeScript-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2015-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![AWS S3](https://img.shields.io/badge/Storage-AWS%20S3%20%7C%20s3v4-569A31?style=for-the-badge&logo=amazons3&logoColor=white)
![Redis](https://img.shields.io/badge/Task%20Worker-Redis%20Queue-DC382D?style=for-the-badge&logo=redis&logoColor=white)

<br/>

**A clinical-grade neurological care platform engineered for automated EEG seizure detection, physical 19-lead anatomical lobe localization, multi-channel emergency crisis alerting, and intelligent caregiver-patient-doctor collaboration.**

<br/>

[System Capabilities](#1-core-system-capabilities) • [Neural EEG Pipeline](#2-neural-eeg-pipeline--spatial-localization) • [Architecture](#3-system-architecture) • [Role Ecosystem](#4-role-ecosystem--access-model) • [Emergency SOS](#5-multi-channel-emergency-sos-engine) • [API Contract](#6-comprehensive-api-reference) • [Getting Started](#7-getting-started--local-development)

</div>

---

## 1. Core System Capabilities

EpiCare bridges clinical neuroscience with modern distributed intelligence to provide real-time decision support, emergency response, and daily epilepsy management:

```mermaid
flowchart TD
    %% ─────────────────────────────────────────────────────────────
    %% STYLING DEFINITIONS FOR RICH GITHUB DISPLAY
    %% ─────────────────────────────────────────────────────────────
    classDef rawInput fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4,font-weight:bold,rx:10px,ry:10px;
    classDef preproc fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#c7d2fe,font-weight:bold,rx:10px,ry:10px;
    classDef aiModel fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#bfdbfe,font-weight:bold,rx:10px,ry:10px;
    classDef spatial fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#a7f3d0,font-weight:bold,rx:10px,ry:10px;
    classDef clinical fill:#3b0764,stroke:#c084fc,stroke-width:2px,color:#e9d5ff,font-weight:bold,rx:10px,ry:10px;
    classDef alert fill:#450a0a,stroke:#f87171,stroke-width:2px,color:#fecaca,font-weight:bold,rx:10px,ry:10px;
    classDef container fill:#0f172a,stroke:#334155,stroke-width:1.5px,color:#94a3b8,rx:12px,ry:12px;

    subgraph Stage1 ["  1. MULTIFORMAT INGESTION & HARMONIZATION  "]
        A["📁 Raw EEG Recording<br/>(EDF / CSV — 10s to 1.5h+)"]:::rawInput
        B["⚡ 10-20 Standard Montage Harmonizer<br/>(19 Canonical Leads: FP1 to PZ)"]:::preproc
        C["🎛️ Signal Preprocessing<br/>(Bandpass 0.5-70Hz + Notch 50/60Hz)"]:::preproc
        A --> B --> C
    end

    subgraph Stage2 ["  2. DUAL-STREAM NEURAL & SPATIAL ENGINE  "]
        D["🧠 1D-CNN + BiLSTM ONNX Inference<br/>(10s Window Probability Curve)"]:::aiModel
        E["⚡ True Physical RMS Power Matrix<br/>(Lead-Specific Voltage Discharge)"]:::spatial
        C --> D
        C --> E
    end

    subgraph Stage3 ["  3. CLINICAL ACTION & CARE NETWORK  "]
        F["🏥 Bento Clinical Workspace<br/>(Patient / Doctor / Caretaker / Admin)"]:::clinical
        G["🚨 Multi-Tier SOS Alert<br/>(GPS + FCM + WhatsApp + SMS + Email)"]:::alert
        H["💊 Smart Adherence Engine<br/>(BID / TID Dosing Windows + Streaks)"]:::clinical
        I["📄 Clinical PDF Dossier<br/>(Print-Ready Diagnostic Export)"]:::clinical
        J["🤖 Grounded Medical Assistant<br/>(MiniLM RAG with Safety Guardrails)"]:::clinical

        D --> F
        E --> F
        F --> G
        F --> H
        F --> I
        F --> J
    end

    class Stage1,Stage2,Stage3 container;
```

---

### Key Clinical Pillars

| Capability | Engineering Architecture | Clinical Value |
| :--- | :--- | :--- |
| **🧠 Neural Seizure Detection** | 1D-CNN + BiLSTM model running via ONNX Runtime with 10-second STFT windowing. | High-sensitivity binary seizure screening with per-window confidence trajectories. |
| **📍 19-Lead Lobe Localization** | Physical RMS voltage extraction mapped directly to cerebral lobes (`FP1–PZ`). | Isolates seizure focus across **Frontal, Temporal, Central, Parietal, & Occipital** lobes. |
| **🚨 Multi-Channel Emergency SOS** | GPS + Cached Location + IP fallback with simultaneous dispatch to WhatsApp, Push, SMS, & Email. | Delivers instant crisis alerts with 1-tap live Google Maps navigation and first-aid instructions. |
| **💊 Dynamic Intake Scheduler** | Intelligent frequency mapping (`BID, TID, QID`) to timed dosing windows (`08:00 AM`, `02:00 PM`, `08:00 PM`). | Tracks 7-day and 30-day adherence percentages, logs late intakes, and monitors compliance streaks. |
| **🤝 Granular Care Networks** | Many-to-many junction networks (`patient_doctor_networks`, `patient_caretaker_networks`). | Empowers caregivers and physicians to monitor patient health records and emergency contacts via proxy. |
| **📄 Clinical PDF Dossier** | 2-page print-ready medical report with Latin-1 typography sanitization and branded data cards. | Provides immediate diagnostic documentation for clinical outpatient appointments. |
| **🤖 Evidence-Grounded AI** | MiniLM vector-embedded assistant grounded in clinical epilepsy guidelines (ILAE, AAN, NHS). | 24/7 patient guidance with programmatic refusals for dosage adjustments and definitive diagnoses. |

---

## 2. Neural EEG Pipeline & Spatial Localization

EpiCare processes continuous clinical recordings of **arbitrary duration** (from brief 10-second checks to 1.5+ hour recordings) using a dual-stream neural and spatial architecture:

```mermaid
sequenceDiagram
    autonumber
    actor Clinician as 👤 Patient / Clinician
    participant Gateway as 🌐 FastAPI Gateway (/eeg)
    participant S3 as 🪣 AWS S3 Storage (s3v4)
    participant Pipeline as 🔬 Preprocessing Engine
    participant ONNX as 🧠 1D-CNN + BiLSTM Model
    participant LobeEngine as 🗺️ Lobe Localization Engine

    Clinician->>Gateway: Upload EDF / CSV Recording
    Gateway->>S3: Stream Raw File with Secure Storage Key
    Gateway->>Clinician: Return EegSession (Status: UPLOADED)

    Clinician->>Gateway: Trigger POST /sessions/{id}/analyze
    Gateway->>S3: Fetch File Bytes
    Gateway->>Pipeline: Harmonize 10-20 Leads & Resample (256Hz)
    
    rect rgb(15, 23, 42)
        Note over Pipeline: Signal Filtering (0.5–70 Hz Bandpass + 50/60 Hz Notch)
        Pipeline->>Pipeline: Extract Physical Lead RMS Voltage Matrix [N, 19]
        Pipeline->>Pipeline: Generate 10s Window STFT Spectrogram [N, 1, 70, 19]
    end

    par Neural Classification
        Pipeline->>ONNX: Execute Seizure Probability Inference
        ONNX-->>Gateway: Temporal Seizure Curve [N Probabilities]
    and Spatial Localization
        Pipeline->>LobeEngine: Correlate Seizure Windows with 19-Lead Power
        LobeEngine-->>Gateway: Anatomical Lobe Dominance & Hemisphere Lateralization
    end

    Gateway->>Clinician: Return Diagnostic Session (JSON + High-Res Spectrogram)
```

### 10–20 International Lead Configuration
EpiCare maps all incoming lead aliases to the standard 19-channel array:
- **Frontal Lobe:** `FP1, FP2, F7, F8, F3, F4, FZ`
- **Temporal Lobe:** `T3 (T7), T4 (T8), T5 (P7), T6 (P8)`
- **Central Region (Rolandic Motor Strip):** `C3, C4, CZ`
- **Parietal Lobe:** `P3, P4, PZ`
- **Occipital Lobe (Visual Cortex):** `O1, O2`

---

## 3. System Architecture

EpiCare is constructed as an asynchronous, modular micro-monolith designed for strict medical data isolation and high throughput:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                    REACT 18 SPA                                        │
│  Patient Console  │  Doctor Workspace  │  Caretaker Dashboard  │  Admin Management     │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │ HTTP / REST & Secure HttpOnly Cookies
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              FASTAPI ASYNC ENGINE CORE                                 │
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌──────────────────────────────┐  │
│  │   Auth & Security    │  │   EEG Analysis Hub   │  │   Emergency Dispatch Engine  │  │
│  │   JWT + Email OTP    │  │   ONNX CNN + BiLSTM  │  │   GPS + FCM + WhatsApp + SMS │  │
│  └──────────────────────┘  └──────────────────────┘  └──────────────────────────────┘  │
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌──────────────────────────────┐  │
│  │  Medication Engine   │  │  Clinical PDF Engine │  │   RAG Clinical Assistant     │  │
│  │  BID/TID Dosing & Log│  │  2-Page Dossier Gen  │  │   MiniLM Vector Knowledge    │  │
│  └──────────────────────┘  └──────────────────────┘  └──────────────────────────────┘  │
└──────────────────┬────────────────────────┬────────────────────────────┬───────────────┘
                   │                        │                            │
                   ▼                        ▼                            ▼
┌──────────────────────────────┐ ┌──────────────────────────┐ ┌──────────────────────────┐
│      POSTGRESQL 15 DB        │ │       REDIS QUEUE        │ │      AWS S3 STORAGE      │
│  27 Relational Tables + RBAC │ │  Background Task Worker  │ │  s3v4 Signature Storage  │
└──────────────────────────────┘ └──────────────────────────┘ └──────────────────────────┘
```

---

## 4. Role Ecosystem & Access Model

EpiCare enforces a strict **Role-Based Access Control (RBAC)** architecture with granular proxy permissions:

```mermaid
graph TD
    classDef patient fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4,font-weight:bold,rx:8px,ry:8px;
    classDef doctor fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#bfdbfe,font-weight:bold,rx:8px,ry:8px;
    classDef caretaker fill:#3b0764,stroke:#c084fc,stroke-width:2px,color:#e9d5ff,font-weight:bold,rx:8px,ry:8px;
    classDef admin fill:#450a0a,stroke:#f87171,stroke-width:2px,color:#fecaca,font-weight:bold,rx:8px,ry:8px;

    User([Authenticated User]):::patient --> RoleCheck{Role Verification}

    RoleCheck -->|PATIENT| P["👤 Patient Portal<br/>• Upload Personal EEG<br/>• Daily Medication Tracker<br/>• Trigger Emergency SOS"]:::patient
    RoleCheck -->|DOCTOR| D["🩺 Doctor Workspace<br/>• Review Patient EEGs<br/>• Approve Connection Requests<br/>• PMDC Credentials Verification"]:::doctor
    RoleCheck -->|CARETAKER| C["🛡️ Caretaker Portal<br/>• Proxy Monitor Connected Patients<br/>• Real-Time Crisis Notifications<br/>• View Care Network & Doctors"]:::caretaker
    RoleCheck -->|ADMIN| A["⚙️ Admin Console<br/>• PMDC Doctor Verification Queue<br/>• User Account Management<br/>• Platform Health Metrics"]:::admin
```

---

## 5. Multi-Channel Emergency SOS Engine

When an emergency is triggered, EpiCare resolves the patient's location using a 3-tier fallback strategy and broadcasts high-priority alerts across 4 delivery channels in parallel:

```mermaid
flowchart TD
    classDef trigger fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#fecaca,font-weight:bold,rx:10px,ry:10px;
    classDef geo fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4,font-weight:bold,rx:8px,ry:8px;
    classDef dispatch fill:#172554,stroke:#3b82f6,stroke-width:2px,color:#bfdbfe,font-weight:bold,rx:8px,ry:8px;
    classDef container fill:#0f172a,stroke:#334155,stroke-width:1.5px,color:#94a3b8,rx:12px,ry:12px;

    Start["🚨 Patient Triggers Emergency SOS"]:::trigger

    subgraph LocationResolver ["  3-TIER LOCATION RESOLVER  "]
        G1["🛰️ Level 1: High-Accuracy GPS (5s Timeout)"]:::geo
        G2["💾 Level 2: Recent 5-Minute Geolocation Cache"]:::geo
        G3["🌐 Level 3: IP-Based Geolocation Fallback"]:::geo
        G1 -->|On Timeout| G2 -->|On Cache Miss| G3
    end

    subgraph Channels ["  PARALLEL MULTI-CHANNEL BROADCAST  "]
        C1["📲 Firebase FCM Push<br/>Instant Background Notification"]:::dispatch
        C2["💬 WhatsApp Business API<br/>Direct Emergency Alert Text"]:::dispatch
        C3["📟 Twilio SMS<br/>Direct Mobile Carrier Alert"]:::dispatch
        C4["✉️ Responsive HTML Email<br/>Live Google Maps Link + First-Aid Guide"]:::dispatch
    end

    Start --> LocationResolver
    LocationResolver --> Channels

    class LocationResolver,Channels container;
```

---

## 6. Comprehensive API Reference

Base URL: `/api/v1` • Interactive Swagger UI: `/docs` • ReDoc: `/redoc`

### Authentication & User Profiles
| Method | Endpoint | Access | Function |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Registers a new user (`PATIENT`, `DOCTOR`, `CARETAKER`) and dispatches email OTP. |
| `POST` | `/auth/verify-email` | Public | Verifies 6-digit OTP and activates the user account. |
| `POST` | `/auth/login` | Public | Authenticates credentials; returns Access Token and sets HttpOnly Refresh Cookie. |
| `POST` | `/auth/refresh` | Public | Exchanges secure cookie for new token pair. |
| `GET` | `/users/me` | Authenticated | Fetches current user profile and role metadata. |
| `PUT` | `/users/me/profile` | Authenticated | Upserts role-specific demographic and medical details. |

### Neural EEG Analysis
| Method | Endpoint | Access | Function |
| :--- | :--- | :--- | :--- |
| `POST` | `/eeg/upload` | Patient / Doctor | Uploads EDF/CSV recording to AWS S3 storage. |
| `GET` | `/eeg/sessions` | Authenticated | Fetches paginated EEG sessions with status and timing metadata. |
| `GET` | `/eeg/sessions/{id}` | Authenticated | Fetches full session detail including anatomical lobe localization. |
| `POST` | `/eeg/sessions/{id}/analyze` | Patient / Doctor | Executes ONNX CNN+BiLSTM model and spatial localization engine. |
| `GET` | `/eeg/sessions/{id}/spectrogram` | Authenticated | Streams high-resolution STFT spectrogram image. |

### Medications & Adherence
| Method | Endpoint | Access | Function |
| :--- | :--- | :--- | :--- |
| `GET` | `/medications/daily-schedule` | Patient / Caretaker | Returns today's active dosing slots (Morning, Noon, Night). |
| `POST` | `/medications` | Patient / Doctor | Adds a new medication regimen. |
| `POST` | `/medications/{id}/logs` | Patient / Caretaker | Logs intake dose as `TAKEN`, `MISSED`, or `SKIPPED`. |
| `GET` | `/medications/logs` | Patient / Caretaker | Fetches historical adherence audit logs (up to 200 items per query). |
| `GET` | `/medications/adherence-stats` | Patient / Caretaker | Calculates 7-day and 30-day compliance percentages and streaks. |

### Emergency SOS & Care Networks
| Method | Endpoint | Access | Function |
| :--- | :--- | :--- | :--- |
| `POST` | `/sos/trigger` | Patient | Dispatches real-time crisis alert across all channels. |
| `GET` | `/emergency/contacts` | Patient / Caretaker | Returns emergency contacts (supports caretaker proxy lookup). |
| `POST` | `/emergency/contacts` | Patient | Adds or updates an emergency contact. |
| `GET` | `/connections/patient/doctors` | Patient / Caretaker | Returns approved healthcare providers in patient care network. |
| `POST` | `/connections/doctors/request` | Patient | Sends connection request to a PMDC-verified doctor. |
| `POST` | `/connections/doctors/approve/{id}` | Doctor (Verified) | Approves patient connection request. |

### Administration & Operations
| Method | Endpoint | Access | Function |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/dashboard/metrics` | Admin | Aggregates global system user counts, sessions, and activity logs. |
| `GET` | `/admin/doctors/pending` | Admin | Lists doctors awaiting PMDC certificate verification. |
| `PATCH` | `/admin/doctors/{id}/verify` | Admin | Approves or rejects doctor PMDC credentials with email notification. |
| `PATCH` | `/admin/users/{id}/status` | Admin | Activates or suspends user accounts. |

---

## 7. Getting Started & Local Development

### Prerequisites
- **Python:** `3.11+` (tested on `3.14`)
- **Node.js:** `20+` & `npm 10+`
- **PostgreSQL:** `15+` running on port `5432`
- **Redis (Optional):** running on port `6379` (in-memory rate limiting active if omitted)

### Backend Setup
```bash
# 1. Navigate to backend directory
cd backend

# 2. Create and activate virtual environment
python -m venv .venv
# On Windows:
.\.venv\Scripts\activate
# On Linux/macOS:
source .venv/bin/activate

# 3. Install dependencies
pip install --upgrade pip
pip install -r requirements.txt

# 4. Configure local environment
cp .env.example .env
# Configure DATABASE_URL, JWT_SECRET, and AWS S3 credentials

# 5. Apply database migrations
alembic upgrade head

# 6. Start development server
uvicorn app.main:app --reload --port 8000
```

### Frontend Setup
```bash
# 1. Navigate to frontend directory
cd frontend

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
# App launches at http://localhost:5173
```

---

## 8. Clinical Guardrails & Ethical AI

1. **Diagnostic Decision Support Boundary:** The ONNX seizure classifier functions strictly as an assistive screening tool and explicitly disclaims definitive clinical diagnoses.
2. **Prescription Safety:** The AI assistant and recommendation systems are programmatically restricted from modifying drug dosages or prescribing medication.
3. **Cryptographic Security:** Passwords and OTP verification codes are hashed using `bcrypt` with unique per-user salts.
4. **Data Isolation:** Uploaded EEG recordings are referenced via UUID storage keys with strict ABAC authorization preventing unauthorized cross-patient data access.

---

## 9. License & Acknowledgments

- **Developed for:** Advanced Final Year Engineering Project (FYP) in Clinical Neuroscience & Artificial Intelligence.
- **Dataset Acknowledgments:** CHB-MIT Scalp EEG Database (Boston Children's Hospital / MIT).
- **License:** MIT Open Source License.

<div align="center">
  <sub>Built with ❤️ for patients, families, and neurologists fighting epilepsy worldwide.</sub>
</div>