# EpiCare — AI-Powered Neurological & Epilepsy Care Platform

<div align="center">

![EpiCare Banner](https://img.shields.io/badge/EpiCare-Neurological%20AI%20Platform-0d9488?style=for-the-badge&logo=medscape&logoColor=white)
![Version](https://img.shields.io/badge/Release-v2.5%20Production--Ready-0284c7?style=for-the-badge)
![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)
![React 18](https://img.shields.io/badge/React%2018-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX%20Runtime-005CED?style=for-the-badge&logo=onnx&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL%2015-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![AWS S3](https://img.shields.io/badge/AWS%20S3-569A31?style=for-the-badge&logo=amazons3&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)

**An intelligent, human-centered neurological healthcare platform delivering real-time EEG seizure detection, anatomical lobe localization, multi-channel emergency dispatch, and clinical care collaboration.**

[Key Features](#1-core-system-capabilities) • [Architecture](#2-system-architecture) • [EEG Pipeline](#4-neural-eeg-pipeline--spatial-localization) • [Emergency SOS](#5-multi-channel-emergency-sos-engine) • [API Contract](#7-comprehensive-api-reference) • [Getting Started](#8-getting-started--local-development) • [Deployment](#9-production-deployment)

</div>

---

## 1. Core System Capabilities

EpiCare integrates clinical neuroscience with modern web intelligence to empower patients, caregivers, neurologists, and healthcare administrators:

```mermaid
flowchart TD
    subgraph Ingestion["1. Multiformat Clinical Ingestion"]
        A[Raw EEG Upload: EDF / CSV] --> B[10-20 Standard Montage Harmonizer]
        B --> C[Signal Preprocessing: Bandpass 0.5-70Hz + Notch 50/60Hz]
    end

    subgraph NeuralAI["2. Deep Learning & Localization"]
        C --> D[1D-CNN + BiLSTM ONNX Inference]
        C --> E[Physical 19-Channel Electrode RMS Power]
        D --> F[Temporal Seizure Probability Curve]
        E --> G[Lobe Dominance: Frontal, Temporal, Central, Parietal, Occipital]
    end

    subgraph CareHub["3. Clinical Action & Emergency Hub"]
        F & G --> H[Patient & Doctor Bento Workspace]
        H --> I[Automated SOS Alert: GPS + WhatsApp + SMS + Push + Email]
        H --> J[Daily Dosing Windows & Adherence Tracker]
        H --> K[Clinical PDF Dossier Generator]
        H --> L[Grounded Clinical AI Assistant]
    end
```

| Dimension | Engineering Feature | Real-World Clinical Impact |
| :--- | :--- | :--- |
| **🧠 Neural EEG Analysis** | 1D-CNN + BiLSTM model running via ONNX Runtime with 10-second STFT windowing. | Automated binary seizure screening with timestamped probability curves and confidence intervals. |
| **📍 Anatomical Lobe Localization** | Physical 19-channel RMS voltage power extraction (`FP1–PZ`) mapped to cerebral lobes. | Identifies seizure foci across **Frontal, Temporal, Central, Parietal, and Occipital** regions without channel distortion. |
| **🚨 Multi-Tier Emergency SOS** | Browser GPS + Cached Fix + IP Geolocation with failover across FCM, WhatsApp, Twilio, & HTML Email. | Instant dispatch to caregivers with 1-tap live Google Maps navigation and medical first-aid guidance. |
| **💊 Smart Medication Engine** | BID / TID / Nocturnal dosing window calculation (`08:00 AM`, `02:00 PM`, `08:00 PM`) with adherence audits. | Prevents missed doses, tracks streaks, and links prescriptions to PMDC-verified doctors. |
| **🤝 Granular Care Networks** | Mutual junction networks (`patient_doctor_networks`, `patient_caretaker_networks`) with proxy authorization. | Enables caretakers and doctors to monitor emergencies, logs, and care plans without permission barriers. |
| **📄 Clinical PDF Dossier** | High-fidelity 2-page clinical report generator with Latin-1 typography sanitization and branded data cards. | Generates print-ready diagnostic summaries for outpatient visits and clinical consultations. |
| **🤖 Evidence-Grounded AI** | MiniLM vector-embedded clinical assistant grounded in ILAE, AAN, and NHS medical guidelines. | 24/7 educational guidance with strict safety guardrails preventing unprescribed dosage changes. |

---

## 2. System Architecture

EpiCare is designed as an asynchronous, decoupled micro-monolith built for high throughput and clinical data safety:

```text
EpiCare/
├── backend/                       # FastAPI (Python 3.14 / 3.11) High-Performance Core
│   ├── app/
│   │   ├── api/                   # Versioned REST Routers & Dependency Injection Guards
│   │   │   ├── deps.py            # RBAC RoleChecker, VerifiedDoctor & Proxy Guards
│   │   │   └── v1/                # auth, eeg, medications, lifestyle, emergency, connections, admin
│   │   ├── core/                  # Security tokens, config, exceptions, logging & CORS
│   │   ├── db/                    # Async PostgreSQL engine & SQLAlchemy 2.0 sessions
│   │   ├── ml/                    # ONNX model loader, registry & tensor parity contracts
│   │   ├── models/                # SQLAlchemy ORM schemas, Enums & Junction Networks
│   │   ├── schemas/               # Pydantic v2 strict serialization models
│   │   ├── services/              # Domain logic: spatial localization, SOS, PDF, email, feature engine
│   │   └── scheduler/             # Background job automation & adherence workers
│   ├── alembic/                   # Database schema evolution & additive migrations
│   └── tests/                     # Pytest suite with mock EEG fixtures & API contracts
├── frontend/                      # React 18 + Vite 6 + TypeScript Responsive SPA
│   ├── src/
│   │   ├── api/                   # Typed Axios API clients with auto-refresh interceptors
│   │   ├── components/            # Reusable UI library (Bento Cards, Modals, Radar Dots, Inputs)
│   │   ├── features/              # Modular feature domains:
│   │   │   ├── auth/              # Dual-token login, OTP registration, and password recovery
│   │   │   ├── dashboard/         # Patient Care Pulse, Seizure Countdown, Bento Grid
│   │   │   ├── eeg/               # Multi-lead waveform visualizer & spectrogram heatmaps
│   │   │   ├── medications/       # Daily intake timeline, dose logging, & adherence audits
│   │   │   ├── emergency/         # Crisis protocols, contact management, & SOS trigger
│   │   │   ├── records/           # Clinical document vault & PDF dossier export
│   │   │   ├── doctor/            # Physician workspace, diagnostic review, & patient roster
│   │   │   ├── caretaker/         # Caregiver dashboard & multi-patient proxy console
│   │   │   ├── admin/             # Platform analytics & doctor PMDC verification queue
│   │   │   └── chat/              # Grounded clinical RAG assistant with multi-session history
│   │   ├── hooks/                 # Custom React hooks (useAuth, useGeolocation, useQuery)
│   │   └── types/                 # Universal TypeScript definitions matching backend contracts
├── models/                        # Versioned ONNX model artifacts & current.json manifest
└── docs/                          # In-depth architectural specifications & database contracts
```

---

## 3. Roles & Permission Model (RBAC)

EpiCare enforces strict **Role-Based Access Control (RBAC)** paired with **Attribute-Based Access Control (ABAC)** for patient-doctor and patient-caretaker relationships:

```mermaid
graph LR
    User[Authenticated User] --> Check{User Role}
    Check -->|PATIENT| P[Patient Console: Upload EEG, Manage Meds, Trigger SOS]
    Check -->|DOCTOR| D[Doctor Console: Review Diagnostics, Approve Connections]
    Check -->|CARETAKER| C[Caretaker Console: Proxy Monitor Patients, View Emergency Contacts]
    Check -->|ADMIN| A[Admin Console: Verify PMDC, Manage Users, Platform Metrics]
```

### 3.1 Role Breakdown

| Role Enum | DB Storage | Primary Responsibilities & Permissions |
| :--- | :--- | :--- |
| **`PATIENT`** | `user_role_enum` | Uploads personal EEGs, manages daily prescriptions, logs lifestyle triggers, and triggers SOS alerts. |
| **`DOCTOR`** | `user_role_enum` | Must provide a valid PMDC number; gains access to review connected patients' EEG recordings, diagnostic reports, and medical history once PMDC-verified by an Admin. |
| **`CARETAKER`** | `user_role_enum` | Designated family member or emergency contact; receives real-time crisis alerts and has proxy read-access to their connected patients' medical records and care network. |
| **`ADMIN`** | `user_role_enum` | Platform administrator; audits platform health metrics, suspends/activates accounts, and reviews doctor PMDC credentials. |

---

## 4. Neural EEG Pipeline & Spatial Localization

The EEG processing pipeline handles clinical recordings of **arbitrary duration** (from 10-second segments to 1.5+ hour recordings) with full 10–20 standard montage harmonization:

```mermaid
sequenceDiagram
    autonumber
    actor User as Patient / Clinician
    participant API as FastAPI /eeg/upload
    participant S3 as AWS S3 Storage
    participant Engine as EEG Analysis Engine
    participant ML as ONNX Runtime (CNN+BiLSTM)
    participant Spatial as Spatial Localization Engine

    User->>API: Upload EDF / CSV recording
    API->>S3: Stream to S3 bucket (s3v4 Signature)
    API->>User: Return EegSession (status: UPLOADED)
    User->>API: Trigger /eeg/sessions/{id}/analyze
    API->>S3: Read raw recording bytes
    API->>Engine: Harmonize 19 electrodes & resample to 256Hz
    Engine->>Engine: Bandpass 0.5–70Hz + 50/60Hz Notch filter
    Engine->>Engine: Extract Physical RMS Lead Power [N, 19]
    Engine->>Engine: 10s Windowing & STFT Spectrogram [N, 1, 70, 19]
    Engine->>ML: Run ONNX Seizure Classifier
    ML-->>Engine: Window Seizure Probabilities [N]
    Engine->>Spatial: Correlate Seizure Windows with Lead Power
    Spatial-->>API: Anatomical Lobe Dominance & Lateralization (L/R)
    API-->>User: Complete Diagnostic Session (JSON + Spectrogram)
```

### 4.1 Canonical 19-Electrode 10–20 Configuration
EpiCare maps all incoming lead names to the international 10–20 standard:
- **Frontal Lobe:** `FP1, FP2, F7, F8, F3, F4, FZ`
- **Temporal Lobe:** `T3 (T7), T4 (T8), T5 (P7), T6 (P8)`
- **Central Region (Motor Strip):** `C3, C4, CZ`
- **Parietal Lobe:** `P3, P4, PZ`
- **Occipital Lobe (Visual Cortex):** `O1, O2`

---

## 5. Multi-Channel Emergency SOS Engine

When a patient triggers an emergency alert, EpiCare resolves their location through a 3-tier fallback strategy and dispatches high-priority notifications across 4 independent delivery channels simultaneously:

```text
               ┌──────────────────────────────────────────────┐
               │         PATIENT TRIGGERS SOS ALERT           │
               └──────────────────────┬───────────────────────┘
                                      │
                                      ▼
               ┌──────────────────────────────────────────────┐
               │           3-Tier Location Resolver           │
               │  1. High-Accuracy GPS (5s timeout)          │
               │  2. Recent 5-Minute Geolocation Cache       │
               │  3. IP-Based Geolocation Fallback            │
               └──────────────────────┬───────────────────────┘
                                      │
       ┌──────────────────────────────┼──────────────────────────────┐
       │                              │                              │
       ▼                              ▼                              ▼
┌──────────────┐              ┌──────────────┐              ┌──────────────────┐
│ Firebase FCM │              │ Meta / Twilio│              │  HTML Rich Email │
│ Push Alert   │              │ WhatsApp/SMS │              │  - 1-Tap Maps Nav│
│ To Caregiver │              │ Direct Text  │              │  - First-Aid Card│
└──────────────┘              └──────────────┘              └──────────────────┘
```

---

## 6. Database Schema Overview

The database is built on **PostgreSQL 15** with 27 relational tables organized into clear functional domains:

```text
┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
│        USERS         │   │   PATIENT_PROFILES   │   │   DOCTOR_PROFILES    │
│ id, email, password, │──<│ id, user_id, DOB,    │   │ id, user_id, PMDC,   │
│ phone, role, is_active│   │ blood_type, timezone │   │ specialty, verified  │
└──────────────────────┘   └──────────────────────┘   └──────────────────────┘
           │                          │                          │
           │                          ├──────────────────────────┤
           │                          ▼                          ▼
           │             ┌─────────────────────────────────────────────┐
           │             │          JUNCTION NETWORKS                  │
           │             │ patient_doctor_networks (PENDING / ACTIVE)  │
           │             │ patient_caretaker_networks (PENDING/ACTIVE) │
           │             └─────────────────────────────────────────────┘
           │
           ├──────────────────────────┬──────────────────────────┐
           ▼                          ▼                          ▼
┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
│     EEG_SESSIONS     │   │     MEDICATIONS      │   │      SOS_EVENTS      │
│ id, user_id, file,   │   │ id, user_id, dosage, │   │ id, user_id, lat,    │
│ status, duration,    │   │ frequency, doctor_id │   │ lon, status, address │
│ spatial_localization │   └──────────┬───────────┘   └──────────┬───────────┘
└──────────┬───────────┘              ▼                          ▼
           ▼               ┌──────────────────────┐   ┌──────────────────────┐
┌──────────────────────┐   │   MEDICATION_LOGS    │   │    SOS_DELIVERIES    │
│     PREDICTIONS      │   │ id, medication_id,   │   │ id, event_id,        │
│ id, session_id,      │   │ taken_at, status     │   │ channel, status      │
│ probability, class   │   └──────────────────────┘   └──────────────────────┘
└──────────────────────┘
```

---

## 7. Comprehensive API Reference

Base URL: `/api/v1` • Interactive Swagger UI: `/docs` • ReDoc: `/redoc`

### 7.1 Authentication & Profile Management
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register new user (`PATIENT`, `DOCTOR`, `CARETAKER`). Generates email OTP. |
| `POST` | `/auth/verify-email` | Public | Verifies 6-digit OTP and activates account. |
| `POST` | `/auth/login` | Public | Authenticates credentials; returns Access Token and sets HttpOnly Refresh Cookie. |
| `POST` | `/auth/refresh` | Public | Exchanges refresh cookie for new token pair. |
| `GET` | `/users/me` | Authenticated | Fetches current authenticated user profile. |
| `PUT` | `/users/me/profile` | Authenticated | Upserts role-specific profile details. |

### 7.2 Neural EEG Analysis
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/eeg/upload` | Patient / Doctor | Uploads EDF or CSV recording to AWS S3. |
| `GET` | `/eeg/sessions` | Authenticated | Lists paginated EEG sessions with status and metadata. |
| `GET` | `/eeg/sessions/{id}` | Authenticated | Fetches session detail including spatial lobe localization data. |
| `POST` | `/eeg/sessions/{id}/analyze` | Patient / Doctor | Runs ONNX BiLSTM inference and spatial localization engine. |
| `GET` | `/eeg/sessions/{id}/spectrogram`| Authenticated | Streams high-resolution STFT spectrogram image. |

### 7.3 Medications & Adherence
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/medications/daily-schedule` | Patient / Caretaker | Returns today's dynamic dosing windows (Morning, Noon, Night). |
| `POST` | `/medications` | Patient / Doctor | Adds a new medication regimen. |
| `POST` | `/medications/{id}/logs` | Patient / Caretaker | Records intake dose as `TAKEN`, `MISSED`, or `SKIPPED`. |
| `GET` | `/medications/logs` | Patient / Caretaker | Fetches historical adherence logs (up to 200 items per query). |
| `GET` | `/medications/adherence-stats` | Patient / Caretaker | Computes 7-day and 30-day adherence percentages and current streak. |

### 7.4 Emergency SOS & Care Networks
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/sos/trigger` | Patient | Triggers immediate multi-channel crisis dispatch. |
| `GET` | `/emergency/contacts` | Patient / Caretaker | Returns verified emergency contact list (supports proxy lookup). |
| `POST` | `/emergency/contacts` | Patient | Adds or updates an emergency contact. |
| `GET` | `/connections/patient/doctors` | Patient / Caretaker | Returns approved healthcare providers in patient care network. |
| `POST` | `/connections/doctors/request` | Patient | Sends connection request to a PMDC-verified doctor. |
| `POST` | `/connections/doctors/approve/{id}`| Doctor (Verified)| Approves patient connection request. |

### 7.5 Administration & Platform Operations
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/dashboard/metrics` | Admin | Aggregates global system counts, active users, and logs. |
| `GET` | `/admin/doctors/pending` | Admin | Lists doctor profiles awaiting PMDC verification. |
| `PATCH`| `/admin/doctors/{id}/verify` | Admin | Approves or rejects doctor PMDC credentials with email notification. |
| `PATCH`| `/admin/users/{id}/status` | Admin | Activates or suspends user accounts. |

---

## 8. Getting Started & Local Development

### 8.1 Prerequisites
- **Python:** `3.11+` (developed on `3.14`)
- **Node.js:** `20+` & `npm 10+`
- **PostgreSQL:** `15+` running on port `5432`
- **Redis (Optional):** running on port `6379` (in-memory fallback active if omitted)

### 8.2 Backend Setup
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
# Edit .env with your DATABASE_URL, JWT_SECRET, and AWS S3 credentials

# 5. Run database migrations
alembic upgrade head

# 6. Start the development server
uvicorn app.main:app --reload --port 8000
```

### 8.3 Frontend Setup
```bash
# 1. Navigate to frontend directory
cd frontend

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
# App will launch at http://localhost:5173
```

### 8.4 Running Tests & Verification
```bash
# Backend Pytest Suite
cd backend
pytest -v

# Frontend TypeScript & Build Check
cd frontend
npm run build
```

---

## 9. Production Deployment

EpiCare is optimized for automated cloud deployments:

- **Backend & Worker:** Deployed on **Railway** via Dockerfile with automated Redis worker synchronization.
- **Object Storage:** **AWS S3** with IAM least-privilege policies and Signature Version 4 (`s3v4`).
- **Database:** Managed **PostgreSQL 15** instance with automated connection pooling.
- **Frontend SPA:** Deployed on **Vercel** with automatic CDN edge caching and client-side routing rewrites.

---

## 10. Security & Clinical Guardrails

1. **Cryptographic Integrity:** Passwords and OTP tokens are hashed using `bcrypt` with unique per-user salts.
2. **Access Token Isolation:** Short-lived access tokens (30 min) paired with secure `HttpOnly`, `SameSite=Lax` refresh cookies.
3. **Clinical Decision Support Boundary:** The ONNX seizure classifier functions strictly as an assistive screening tool and explicitly disclaims definitive clinical diagnoses.
4. **Prescription Authority:** AI chat and recommender modules are programmatically forbidden from modifying drug dosages or prescribing controlled substances.
5. **Data Protection:** All storage keys are generated using UUIDv4 abstractions preventing directory traversal.

---

## 11. License & Acknowledgments

- **Developed for:** Advanced Final Year Engineering Project (FYP) in Clinical Neuroscience & Artificial Intelligence.
- **Dataset Acknowledgments:** CHB-MIT Scalp EEG Database (Boston Children's Hospital / MIT).
- **License:** MIT Open Source License.

<div align="center">
  <sub>Built with ❤️ for patients, families, and neurologists fighting epilepsy worldwide.</sub>
</div>