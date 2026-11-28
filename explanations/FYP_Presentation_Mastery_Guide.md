# EpiCare FYP — Complete Presentation & Defense Mastery Guide

> **Purpose:** Everything you need to present, demonstrate, and defend **EpiCare** to your FYP evaluators with 100% confidence—covering **What** was built, **Why** each decision was made, **How** the system works end-to-end, **Exact Code Locations** when evaluators ask *"Show me in the code"*, **Diagrams & Flows**, and **Live Demo Walkthrough**.
>
> **Deployed App:** `https://epi-care-v1.vercel.app/dashboard`  
> **Demo Patient Login:** `opsigma089@gmail.com` / `Opsigma@123`

---

## 1. The 60-Second Elevator Pitch (How to Open Your Presentation)

> *"EpiCare is a full-stack, AI-powered neurological healthcare platform for epilepsy screening, daily disease management, and emergency crisis response. It solves two major problems: first, manual EEG review by neurologists is slow and scarce; second, epilepsy patients lack unified daily tracking for medications, triggers, and real-time SOS alerting.*
>
> *Our system ingests clinical EDF/CSV EEG recordings of any duration, harmonizes them to the international 19-channel 10–20 montage, runs a frozen cross-domain 2D SE-Residual CNN via ONNX Runtime for seizure detection, computes physical electrode RMS power for anatomical lobe localization, and connects Patients, Doctors, Caretakers, and Admins in a role-based care network—backed by an evidence-grounded MiniLM RAG assistant, deterministic lifestyle recommender, 2-page clinical PDF dossier export, and multi-channel Emergency SOS."*

---

## 2. System Architecture & Diagrams (Aligned with COMSATS SDD Rubric)

### 2.1 High-Level Deployment & System Architecture

```mermaid
flowchart TB
    classDef client fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4
    classDef api fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#bfdbfe
    classDef worker fill:#3b0764,stroke:#c084fc,stroke-width:2px,color:#e9d5ff
    classDef storage fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#a7f3d0

    subgraph Frontend ["Frontend (Vercel — React 18 + TypeScript + Vite)"]
        UI["Patient / Doctor / Caretaker / Admin Portals"]:::client
    end

    subgraph Backend ["Backend API (FastAPI + Python + Uvicorn)"]
        GW["REST API /api/v1 (JWT + HttpOnly Refresh Cookie)"]:::api
        ML["ONNX Runtime (model.onnx — Phase12 2D SE-ResNet)"]:::api
        RAG["MiniLM RAG Runtime (rag04_minilm_frozen_v1)"]:::api
        REC["Deterministic Recommender + Feature Engine"]:::api
        SOS["Multi-Channel SOS (FCM, WhatsApp, Twilio, Email)"]:::api
        PDF["Clinical Dossier PDF (fpdf2, Latin-1 Safe)"]:::api
    end

    subgraph AsyncInfra ["Data & Async Infrastructure"]
        PG[("PostgreSQL + pgvector (Railway)")]:::storage
        RD[("Redis Queue + Worker (eeg_worker.py)")]:::worker
        S3[("AWS S3 Bucket (s3v4 Signature)")]:::storage
    end

    UI -->|HTTPS REST + Cookies| GW
    GW --> PG
    GW --> S3
    GW -->|Enqueue EEG Job| RD
    RD -->|Process Long EDFs| ML
    GW --> ML
    GW --> RAG
    GW --> REC
    GW --> SOS
    GW --> PDF
```

**Why this architecture?**
1. **Decoupled Training vs. Serving:** Training notebooks produce versioned artifacts (`models/seizure_detector/versions/v1/model.onnx`); the backend never imports PyTorch training code—only lightweight **ONNX Runtime**.
2. **Async Background Worker (Redis):** Clinical EEGs can be 1.5+ hours (50+ MB). Uploading streams to **AWS S3 (`s3v4`)** and queues a **Redis** job so the HTTP request never times out.
3. **Strict RBAC & Care Networks:** Patients, Doctors (PMDC-verified), Caretakers, and Admins have isolated portals with proxy read permissions via junction tables (`patient_doctor_networks`, `patient_caretaker_networks`).

---

### 2.2 End-to-End EEG Processing & Localization Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as Patient / Doctor
    participant API as FastAPI (/api/v1/eeg)
    participant S3 as AWS S3 (s3v4)
    participant Queue as Redis Worker (eeg_worker)
    participant Prep as eeg_preprocessing.py + channel_mapper.py
    participant ONNX as inference.py (model.onnx)
    participant Lobe as spatial_localization.py
    participant DB as PostgreSQL

    User->>API: POST /eeg/upload (EDF or CSV)
    API->>S3: Stream validated file (UUID key)
    API->>DB: Save EegSession (status = UPLOADED)
    API-->>User: 201 Created (session_id)

    User->>API: POST /eeg/sessions/{id}/analyze
    API->>Queue: Enqueue analyze_eeg_session(session_id)
    API-->>User: 202 Accepted (status = QUEUED)

    Queue->>S3: Download EDF/CSV bytes
    Queue->>Prep: Harmonize to 19 canonical 10-20 leads + resample 256 Hz
    Prep->>Prep: 0.5-70 Hz Butterworth bandpass + 50/60 Hz notch + CAR
    Prep->>Prep: Split into 10s windows -> Z-score & clip [-8, 8]
    Prep->>Prep: Hamming STFT (256/128) -> [N, 1, 70, 19] + Physical RMS [N, 19]
    Queue->>ONNX: Run batched inference -> sigmoid probabilities [N]
    ONNX->>ONNX: Causal temporal policy (mean w=3, threshold=0.30)
    Queue->>Lobe: Map [N, 19] physical RMS power to 5 lobes & hemispheres
    Queue->>DB: Persist Prediction + Lobe Summary (status = COMPLETED)
```

---

### 2.3 EEG Session State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> UPLOADED: File validated & saved to S3/Local
    UPLOADED --> QUEUED: POST /eeg/sessions/{id}/analyze
    QUEUED --> VALIDATING: Worker picks up job
    VALIDATING --> PREPROCESSING: EDF/CSV header & signal valid
    VALIDATING --> INVALID: Corrupted / unreadable file
    PREPROCESSING --> INFERENCE_RUNNING: STFT [N,1,70,19] + RMS [N,19] ready
    INFERENCE_RUNNING --> COMPLETED: ONNX + Lobe Localization saved
    PREPROCESSING --> FAILED: Runtime error
    INFERENCE_RUNNING --> FAILED: Model unavailable / NaN
    INVALID --> QUEUED: Retry analyze
    FAILED --> QUEUED: Retry analyze
```

---

### 2.4 Emergency SOS 3-Tier Location & Multi-Channel Dispatch Flow

```mermaid
flowchart LR
    classDef trig fill:#450a0a,stroke:#ef4444,color:#fecaca
    classDef loc fill:#042f2e,stroke:#14b8a6,color:#5eead4
    classDef chan fill:#172554,stroke:#3b82f6,color:#bfdbfe

    T["Patient Triggers SOS"]:::trig --> L1["Tier 1: Browser GPS (5s timeout)"]:::loc
    L1 -->|Timeout / Denied| L2["Tier 2: 5-Min Cached Fix"]:::loc
    L2 -->|Cache Miss| L3["Tier 3: IP Geolocation Fallback"]:::loc

    L1 & L2 & L3 --> D["POST /api/v1/emergency/sos"]:::chan
    D --> C1["Firebase FCM Push"]:::chan
    D --> C2["WhatsApp Business API"]:::chan
    D --> C3["Twilio SMS"]:::chan
    D --> C4["HTML Email + Google Maps Link"]:::chan
```

---

## 3. AI Model Selection Story (Phase 01 → Phase 20)

Evaluators **will** ask: *"Why did you choose this model? What else did you try? What were your numbers?"*  
Here is the exact, honest, defensible research progression from `Summarize Model Selection.pdf` and `backend/models/seizure_detector/versions/v1/metrics.json`:

### 3.1 Datasets Used
1. **TUH EEG Corpus (Primary Development Dataset):**
   - **200 patients** (100 epilepsy, 100 no-epilepsy), **698 sessions**, **2,808 EDFs**, **310 annotated seizure events**.
   - **626.766 hours total**, only **4.7705 hours seizure** → **~130:1 class imbalance**.
   - *Why this matters:* Because of 130:1 imbalance, **Accuracy is misleading**; we used **AUPRC** (Area Under Precision-Recall Curve), **AUROC**, **Sensitivity**, and **patient-wise splits** (never leaking the same patient across train/val/test).
2. **Siena Scalp EEG (Cross-Dataset Transfer Learning):**
   - **14 subjects**, **41 EDFs**, **512 Hz**, **47 seizure events**, **141.02 hours** (Patient split: 8 train / 3 val / 3 test).
   - *Purpose:* Test if a model trained on TUH generalizes to a completely different hospital/equipment setup.
3. **CHB-MIT (Locked Final External Evaluation):**
   - **4 biological subjects**, **67,535 windows**, **31 seizure events**.
4. **EpiEEG Normal (External Specificity Holdout):**
   - **5 patients**, **1,085 windows**, **0 seizure events** (pure normal EEG).

### 3.2 Standardized Preprocessing (`Phase02`)
Every recording is converted into **two paired representations** from the exact same 10-second windows:
- **19 Canonical 10–20 Channels:** `FP1, FP2, F7, F8, F3, F4, T3, T4, C3, C4, T5, T6, P3, P4, O1, O2, FZ, CZ, PZ`
- **Resampling:** `256 Hz` (10s = `2,560` samples)
- **Filtering:** `0.5–70 Hz` Butterworth bandpass + Notch (`60 Hz` TUH / `50 Hz` Siena / adaptive powerline detection in production)
- **Re-referencing:** Common Average Reference (CAR)
- **Normalization:** Per-channel, per-window Z-score + clipping `[-8, 8]`
- **Representation 1 (1D):** `[B, 19, 2560]`
- **Representation 2 (2D STFT Spectrogram):** `[B, 1, 70, 19]` (70 frequency bins 1–70 Hz × 19 time frames)

### 3.3 Model Selection Comparison Table (Memorize These Numbers!)

| Phase | Model / Experiment | Test AUPRC | Test AUROC | Key Result & Decision |
|---|---|---|---|---|
| **Phase03A** | 1D CNN Baseline (`patient_aware_1to1`) | `0.0362` | `0.4246` | **Rejected** — 4,048 false positives, AUROC < 0.5 |
| **Phase03B** | 1D Residual + Attention CNN | `0.0641` | `0.5619` | **Secondary only** — Sensitivity only `17.70%` |
| **Phase04A** | **2D STFT SE-ResNet + Focal Loss** (`128-D` emb, Dropout `0.40`) | **`0.3190`** | **`0.8010`** | **Major Breakthrough** — Sensitivity jumped to `65.19%` |
| **Phase05** | 1D + 2D Late Weighted Fusion (`threshold=0.71`) | `0.1462` | `0.7728` | **Rejected** — Weaker 1D branch added noise (`0.3190 → 0.1462`) |
| **Phase06** | Event-Level Evaluation (rolling-mean w=5, thr=0.65) | — | — | Event Precision `6.88%`, Event F1 `0.1227`, `4.47` FP/hr — proved window metrics ≠ event detection |
| **Phase09** | Zero-Shot TUH → Siena | `0.1753` (2D) vs `0.1000` (1D) | `0.7120` (2D) | 2D generalized better, but Sensitivity was `24.64%` |
| **Phase11** | Siena 2D Fine-Tuning (`full_selected_gamma_robust`, half alignment) | `0.1947` (Siena) | `0.6598` | **Promoted** — Improved Siena without forgetting TUH (`0.4876` val AUPRC) |
| **Phase12** | **Final Selected: Mixed 50:50 TUH/Siena Replay** (`mixed_replay_partial_50_50`) | **`0.3630` (TUH)** / **`0.1935` (Siena)** | **`0.7918` (TUH)** / **`0.6642` (Siena)** | **FROZEN PRODUCTION MODEL (`model.onnx`)** — Improved TUH while preserving Siena |
| **Phase13–18.5B** | Gated fusion, CHB fine-tuning, 3-domain, 1,690 hard-negative replay | — | — | **Not promoted** — None beat Phase12 across domains |

### 3.4 Final Locked External Evaluation (`Phase20` — Be Honest & Scientific!)
- **CHB-MIT Locked Test (67,535 windows, 31 seizures):**
  - **Event Sensitivity:** **`100%` (31/31 seizures detected!)**
  - **Event Precision:** `10.31%` | **Event F1:** `18.70%` | **FP/hour:** `1.066` | **AUROC:** `0.7726` | **AUPRC:** `0.0271`
- **EpiEEG Normal Holdout (1,085 windows, 0 seizures):**
  - **Window Specificity:** `4.70%` | **FP/hour:** `6.94`
- **How to defend this to evaluators:**
  > *"Our frozen Phase12 model (`EpiCarePhase12SpectrogramCNN`) achieves 100% event sensitivity on CHB-MIT (catching all 31/31 seizures), which is critical for a screening assistant. However, we explicitly set `clinical_readiness_claim: false` in `model_config.json` and `metrics.json` because unseen normal EEG still triggers false positives (`4.70%` specificity on EpiEEG). Therefore, EpiCare is strictly positioned as a **Clinical Decision Support / Screening Assistant**, never an autonomous diagnostic replacement."*

---

## 4. "Show Me in the Code!" — Exact File & Function Map

When an evaluator asks *"Where did you implement X? Show me the code"*, open these exact files:

| What Evaluators Ask | Exact File Path | Key Symbol / Function / What to Point At |
|---|---|---|
| **App Entry & Security Headers** | `backend/app/main.py` | FastAPI lifespan, CORS, `SecurityHeadersMiddleware`, router registration |
| **JWT + HttpOnly Refresh + OTP** | `backend/app/api/v1/auth.py`, `backend/app/core/security.py` | `/register`, `/verify-email`, `/login` (sets HttpOnly cookie), `/refresh`, bcrypt hashing |
| **RBAC & Care Network Proxy** | `backend/app/core/permissions.py`, `backend/app/api/deps.py` | `RoleChecker`, `VerifiedDoctor`, `TargetPatientIdForRead` |
| **EEG Upload & S3 (`s3v4`)** | `backend/app/api/v1/eeg.py`, `backend/app/services/storage/s3.py` | `POST /eeg/upload`, `signature_version="s3v4"`, UUID keys, `stream_validate_eeg_to_tempfile` |
| **Redis Background Worker** | `backend/app/worker/queue.py`, `backend/app/worker/eeg_worker.py` | Async job enqueueing & execution for long 1.5h+ EDF files |
| **10–20 Montage Harmonization** | `backend/app/services/channel_mapper.py` | `CANONICAL_CHANNELS` (19 leads), `harmonize_signal`, bipolar-to-referential reconstruction |
| **Preprocessing & STFT + RMS** | `backend/app/services/eeg_preprocessing.py` | `preprocess_eeg()` — 0.5–70 Hz bandpass, notch, CAR, 10s windows, STFT `[N,1,70,19]`, physical RMS `[N,19]` |
| **ONNX Model Serving** | `backend/app/ml/model_loader.py`, `backend/app/ml/inference.py` | Loads `model.onnx`, `_run_session()`, `causal_mean(window=3)` -> threshold `0.30` |
| **Frozen Model Artifacts** | `backend/models/seizure_detector/versions/v1/` | `model.onnx`, `model_config.json`, `metrics.json`, `temporal_policy.json`, `checksum.txt` |
| **Anatomical Lobe Localization** | `backend/app/services/spatial_localization.py` | `CHANNEL_ANATOMY`, `compute_spatial_localization()` (Frontal, Temporal, Central, Parietal, Occipital + Left/Right) |
| **RAG Clinical Assistant** | `backend/app/services/rag_runtime/service.py` | `FrozenMiniLMRetriever` (`rag04_minilm_frozen_v1`), `router_v3.py`, `generation_policy.py` (refuses dosage/diagnosis) |
| **Medication & Adherence** | `backend/app/api/v1/medications.py` | BID/TID/QID dosing windows (`08:00`, `14:00`, `20:00`), 7d/30d adherence & streaks |
| **Rule-Based Recommender** | `backend/app/services/feature_engine.py`, `backend/app/services/recommender.py` | `PatientFeatureSnapshot`, `RULES` list (Sleep, Stress, Adherence, Triggers) |
| **Emergency SOS & Geolocation** | `frontend/src/utils/geolocation.ts`, `backend/app/services/sos_provider.py` | 3-tier GPS/Cache/IP resolver; FCM, WhatsApp, Twilio SMS, HTML Email dispatch |
| **2-Page Clinical PDF Dossier** | `backend/app/services/pdf_report.py` | `fpdf2` generator, `_safe_latin1()` sanitization, branded 2-page dossier |
| **Frontend Routing & Portals** | `frontend/src/App.tsx`, `frontend/src/api/client.ts` | `RoleBasedDashboard` (`PATIENT`, `DOCTOR`, `CARETAKER`, `ADMIN`), Axios token refresh queue |

---

## 5. Live Demo Walkthrough (`https://epi-care-v1.vercel.app/dashboard`)

Login as Patient: **`opsigma089@gmail.com`** / **`Opsigma@123`**

1. **Patient Dashboard (`/dashboard`):** Show Care Pulse overview, medication streak, seizure log summary, and quick SOS access.
2. **EEG Analysis (`/eeg`):**
   - Upload an `.edf` or `.csv` file (or open an existing completed session).
   - Point out: **Window-by-window seizure probability curve**, **Dark-mode STFT Spectrogram**, and **19-Channel Lobe Localization** (Frontal / Temporal / Central / Parietal / Occipital + Left/Right hemisphere).
   - Show the **2-Page Clinical PDF Dossier** download button.
3. **Medications (`/medications`):** Show active prescriptions, daily Morning/Noon/Night dosing windows, and 7-day / 30-day adherence percentage.
4. **Lifestyle & Insights (`/lifestyle`, `/recommendations`):** Show sleep/stress/trigger logs and how the deterministic recommender surfaces actionable insights.
5. **Clinical AI Chatbot (`/chat`):** Ask a general epilepsy first-aid question (grounded with WHO/CDC/ILAE/NHS sources), then ask *"Change my Levetiracetam dose to 1000mg"* to demonstrate the **clinical safety refusal guardrail**!
6. **Emergency SOS (`/emergency`):** Show configured emergency contacts and explain the 3-tier geolocation + 4-channel dispatch flow (without spamming real contacts unless demonstrating test mode).

---

## 6. Rapid-Fire Evaluator Q&A Cheat Sheet

**Q1: Why did you use 2D STFT Spectrograms instead of raw 1D EEG?**  
> *In Phase03A/03B, raw 1D CNNs failed to generalize across unseen patients (AUPRC 0.0362 → 0.0641, sensitivity 17.7%). Converting 10s windows to 2D time-frequency STFT spectrograms (`[1, 70, 19]`) with a 2D SE-ResNet + Focal Loss in Phase04A boosted test AUPRC ~5× to `0.3190` and sensitivity to `65.19%`.*

**Q2: Why didn't you fuse the 1D and 2D models?**  
> *We tested late weighted averaging in Phase05 (`threshold=0.71`), and test AUPRC dropped from `0.3190` to `0.1462` because the weaker 1D branch injected noise.*

**Q3: Why is your threshold `0.30` and what is `causal_mean(window=3)`?**  
> *It's a causal trailing moving average over the last 3 windows (30 seconds, using no future data) followed by threshold `0.30`, loaded from `temporal_policy.json`. A lower threshold prioritizes high seizure sensitivity (`100%` event sensitivity on CHB-MIT).*

**Q4: How do you localize which brain lobe the seizure is in?**  
> *In `eeg_preprocessing.py`, we extract true physical electrode RMS voltage power `[N, 19]` directly from the 19 harmonized 10–20 leads (`FP1–PZ`). In `spatial_localization.py`, we mask the seizure windows (`probs >= 0.30`) and aggregate each channel's energy into the 5 anatomical lobes (Frontal, Temporal, Central, Parietal, Occipital) and Left/Right hemispheres.*

**Q5: How do you prevent the AI Chatbot from giving dangerous medical advice?**  
> *Our `rag_runtime` uses a frozen MiniLM retriever (`rag04_minilm_frozen_v1`) over vetted sources (WHO, CDC, NICE, ILAE, NHS), a strict JSON answer schema (`answer_schema.py`), and `generation_policy.py` safety templates that programmatically refuse prescription/dosage changes or definitive diagnoses and trigger emergency triage for status epilepticus.*

**Q6: How do you handle 1-hour+ EEG files without timing out the web server?**  
> *`POST /eeg/upload` streams the file to AWS S3 (`s3v4`), and `POST /eeg/sessions/{id}/analyze` enqueues a background job in Redis (`eeg_worker.py`). We verified 1.5-hour (5,400s / 540 windows / 50 MB) EDF processing end-to-end.*
