# EpiCare — Complete System Architecture Diagrams
### FYP Defense Reference | FA23-BAI-021 | COMSATS University Islamabad

---

> [!IMPORTANT]
> This document contains **6 architecture diagrams**, each with a full explanation. Present these one at a time to evaluators. Diagrams are numbered in the order you should explain them.

---

## DIAGRAM 1 — Master System Architecture (Box-and-Line)

> **What to say before showing it:**
> *"This is the top-level architecture of EpiCare. It shows all 5 major zones of the system: the users who interact with it, the frontend client, the backend server, the AI processing layer, and all the external services we integrated."*

```mermaid
flowchart TD
    subgraph USERS["👥 ZONE 1 — USER ROLES (4 Roles)"]
        P["🧑‍⚕️ Patient\n- Upload EEG\n- View seizure history\n- SOS trigger\n- Chat with RAG"]
        D["👨‍⚕️ Doctor\n- Review patient EEGs\n- Read PDF reports\n- Monitor dashboard"]
        C["👨‍👩‍👦 Caretaker\n- Receive SOS alerts\n- Monitor patient\n- View records"]
        A["🔑 Admin\n- Manage all users\n- System health\n- Role assignment"]
    end

    subgraph FRONTEND["💻 ZONE 2 — FRONTEND (React 18 + TypeScript + Vite → Vercel)"]
        AUTH["Auth Module\nJWT Login / Register\nRole-based routing"]
        DASH["Dashboard\nSeizure timeline\nStats & charts"]
        EEGUP["EEG Upload UI\nDrag-and-drop\nEDF / CSV support"]
        SOSUI["Emergency SOS\nOne-tap button\nLive GPS capture"]
        RAGUI["AI Chat UI\nMiniLM Q&A\nSafety guardrails"]
        PDFU["PDF Report Viewer\nClinical documents\nDownload link"]
        RECUI["Lifestyle Panel\nMedications\nRecommendations"]
    end

    subgraph BACKEND["⚙️ ZONE 3 — BACKEND (FastAPI + Python 3.11 → Railway)"]
        direction TB
        APIGW["API Gateway\nFastAPI + CORS\nRate Limiter\nIdempotency Middleware"]

        subgraph APIS["REST API Endpoints (/api/v1/...)"]
            R1["/auth — JWT tokens"]
            R2["/eeg — Upload & process"]
            R3["/seizures — History & stats"]
            R4["/emergency — SOS trigger"]
            R5["/rag — AI chat"]
            R6["/recommendations — Lifestyle"]
            R7["/clinical_documents — PDF export"]
            R8["/connections — Care network"]
            R9["/medications — Drug log"]
            R10["/admin — System mgmt"]
        end

        subgraph SERVICES["Business Logic Services"]
            S1["eeg_preprocessing.py\nMontage harmonization\nSTFT spectrogram"]
            S2["spatial_localization.py\nRMS power per electrode\nLobe mapping"]
            S3["sos_provider.py\nProvider chain\nFCM/WhatsApp/SMS/Email"]
            S4["pdf_report.py\nFPDF2 Latin-1\n2-page clinical dossier"]
            S5["recommender.py\nDeterministic rules\nLifestyle advice"]
            S6["rag_ingestion.py\nVector index builder\nWHO/CDC/ILAE corpus"]
        end

        subgraph ML["ML Layer"]
            INF["inference.py\nONNX Runtime\nBatch=96 windows"]
            MODEL["Frozen SE-ResNet CNN\nPhase 12 of 20\nInput: [N, 1, 70, 19]"]
            LOADER["model_loader.py\nSingleton loader\nWarm-up on boot"]
        end

        QUEUE["Redis Queue\neeg_worker.py\nAsync job processing"]
        SCHED["APScheduler\nPeriodic tasks\nCleanup jobs"]
    end

    subgraph DATA["🗄️ ZONE 4 — DATA LAYER"]
        PG["PostgreSQL\n(Railway)\n18 tables\nSQLAlchemy 2.0 async"]
        S3STORE["AWS S3\nEDF/CSV files\nPDF reports\nS3v4 Signed URLs"]
        REDIS["Redis Cache\n(Railway)\nRate limiting\nJob queue"]
        VECTOR["Vector Index\nMiniLM 384-dim\nRAG embeddings\n.npy file on S3"]
    end

    subgraph EXTERNAL["🌐 ZONE 5 — EXTERNAL APIs"]
        GMAIL["Gmail REST API\nOAuth2\nSOS + Report emails"]
        FCM["Firebase FCM\nPush notifications\nAndroid/iOS/Web"]
        WA["WhatsApp Business\nMeta Graph API\nSOS messages"]
        TWI["Twilio SMS\nREST API\nSOS fallback"]
        IPWHO["ipwho.is\nFree IP Geolocation\nNo API key"]
        GMAPS["Google Maps URL\nCoordinate embed\nNo SDK/key"]
        OPENAI["OpenAI API\ngpt-4o-mini\nRAG generation"]
        AWSS3API["AWS S3 API\nboto3 + SigV4\nFile storage"]
    end

    %% User → Frontend
    P & D & C & A --> FRONTEND

    %% Frontend → Backend
    AUTH & EEGUP & SOSUI & RAGUI & DASH --> APIGW
    PDFU & RECUI --> APIGW

    %% API Gateway → Endpoints
    APIGW --> APIS

    %% Endpoints → Services
    R2 --> S1 --> QUEUE
    QUEUE --> INF --> MODEL
    INF --> S2
    R4 --> S3
    R7 --> S4
    R6 --> S5
    R5 --> S6

    %% ML Chain
    LOADER --> MODEL
    MODEL --> INF

    %% Services → Data Layer
    APIS --> PG
    S1 --> S3STORE
    S4 --> S3STORE
    APIGW --> REDIS

    %% RAG → Vector + OpenAI
    S6 --> VECTOR
    S6 --> OPENAI

    %% SOS → External
    S3 --> GMAIL
    S3 --> FCM
    S3 --> WA
    S3 --> TWI

    %% Geolocation
    SOSUI --> IPWHO
    S3 --> GMAPS

    %% Storage
    S3STORE --> AWSS3API
```

---

### ✅ What Each Zone Does — Your Verbal Explanation

| Zone | What it is | Technology |
|------|-----------|------------|
| **Zone 1 — Users** | 4 roles with different permissions and dashboards | Role-Based Access Control |
| **Zone 2 — Frontend** | The web interface the user sees and clicks | React 18, TypeScript, Vite, deployed on Vercel |
| **Zone 3 — Backend** | Server that handles all business logic and AI | FastAPI (Python), deployed on Railway.app |
| **Zone 4 — Data Layer** | Where all data is permanently stored | PostgreSQL, AWS S3, Redis |
| **Zone 5 — External APIs** | Third-party services we integrate with | Gmail, Firebase, WhatsApp, Twilio, OpenAI, AWS |

---

## DIAGRAM 2 — EEG Processing Pipeline (The Core AI Flow)

> **What to say:**
> *"This is the most technically important diagram — it shows exactly what happens from the moment a patient uploads an EEG file to the moment a seizure report appears on the dashboard."*

```mermaid
flowchart TD
    A["📁 Patient Uploads EEG File\n.edf or .csv format\nAny duration, any channel count"] 

    A --> B["STEP 1: File Validation\neeg_validation.py\n• Check file format\n• Check minimum duration\n• Reject corrupted files"]

    B --> C["STEP 2: Store to AWS S3\nstorage service\n• Generate unique S3 key\n• Upload with SigV4\n• Save S3 path to PostgreSQL"]

    C --> D["STEP 3: Queue Job\nRedis Queue → eeg_worker.py\n• Job ID returned to frontend\n• Processing runs in background\n• Frontend polls for status"]

    D --> E["STEP 4: EEG Reading\neeg_reader.py + MNE library\n• Read EDF binary format\n• Extract signal arrays\n• Extract metadata: sampling rate, channel names"]

    E --> F["STEP 5: Montage Harmonization\nchannel_mapper.py\n• Map ANY channel names → standard 10-20 names\n• Select the 19 international channels\n• Drop non-EEG channels (ECG, EMG, etc.)"]

    F --> G["STEP 6: Signal Preprocessing\neeg_preprocessing.py\n• Resample → 256 Hz contract rate\n• Apply bandpass filter: 0.5–40 Hz\n• Reference: Common Average Referencing\n• Segment into 10-second windows"]

    G --> H["STEP 7: STFT Spectrogram Generation\neeg_preprocessing.py\n• scipy.signal.spectrogram per window\n• Parameters: nperseg=256, noverlap=128\n• Output shape per window: [1, 70, 19]\n  (1 channel-dim, 70 freq bins, 19 EEG channels)"]

    H --> I["STEP 8: Batch ONNX Inference\ninference.py\n• Stack all windows: [N, 1, 70, 19]\n• Run SE-Residual CNN via ONNX Runtime\n• Batch size = 96 windows at a time\n• Output: N seizure probabilities (0.0–1.0)"]

    I --> J["STEP 9: Causal Temporal Smoothing\ninference.py\n• causal_mean(window=3)\n• Smooths out single-window spikes\n• Prevents false alarms from noise artifacts"]

    J --> K["STEP 10: Threshold Decision\nconfig: threshold = 0.30\n• If smoothed probability ≥ 0.30 → Seizure\n• If smoothed probability < 0.30 → Normal\n• Low threshold = High Sensitivity (catch more seizures)"]

    K --> L["STEP 11: Spatial Localization\nspatial_localization.py\n• Compute RMS power per electrode\n• Map electrode → anatomical lobe\n  Fp1,Fp2 → Frontal | O1,O2 → Occipital\n  T3,T4,T5,T6 → Temporal | C3,C4,Cz → Central\n  P3,P4,Pz → Parietal\n• Report: which lobe was most active"]

    L --> M["STEP 12: Store Results\nPostgreSQL — predictions table\n• Seizure flag (boolean)\n• Probability score\n• Lobe localization result\n• Timestamps of detected events"]

    M --> N["STEP 13: Generate PDF Report\npdf_report.py + FPDF2\n• 2-page clinical dossier\n• Patient info + seizure timeline\n• Spectrogram snapshot\n• Uploaded to S3, link saved to DB"]

    N --> O["✅ Dashboard Updated\nDoctor + Patient see:\n• Seizure count and timeline\n• Lobe map visualization\n• PDF download link\n• Lifestyle recommendations"]

    %% Styling
    style A fill:#4a90d9,color:#fff
    style I fill:#e74c3c,color:#fff
    style K fill:#e67e22,color:#fff
    style L fill:#8e44ad,color:#fff
    style O fill:#27ae60,color:#fff
```

---

### ✅ The Key Numbers Evaluators Will Ask About

| Parameter | Value | Why This Value |
|-----------|-------|----------------|
| `CONTRACT_SAMPLING_RATE` | 256 Hz | Standard clinical EEG rate; enough for 0–128 Hz Nyquist range |
| `WINDOW_SECONDS` | 10 seconds | Standard clinical EEG epoch used in medical literature |
| `STFT_NPERSEG` | 256 samples | Gives 128 unique frequency bins at 256 Hz |
| `STFT_NOVERLAP` | 128 samples | 50% overlap = time-frequency trade-off balance |
| **Shape `[1, 70, 19]`** | 1 × 70 freq bins × 19 channels | The spectrogram "image" fed to the CNN |
| **Shape `[N, 1, 70, 19]`** | N windows batched | N = number of 10-second segments in the full EEG file |
| Threshold | 0.30 | Chosen to maximize seizure sensitivity; clinically safer to over-detect |
| Batch size | 96 | GPU/CPU memory trade-off; runs all 96 windows in one ONNX forward pass |

---

## DIAGRAM 3 — Emergency SOS System (Multi-Channel Alert Chain)

> **What to say:**
> *"When a patient presses the emergency button, the system executes a multi-channel alert chain. This diagram shows how the SOS flows from a single button press to reaching the caretaker through the best available communication channel."*

```mermaid
sequenceDiagram
    actor Patient as 🧑 Patient (Browser)
    participant Geo as 📍 Geolocation Resolver
    participant FE as 💻 React Frontend
    participant BE as ⚙️ FastAPI Backend
    participant DB as 🗄️ PostgreSQL
    participant Chain as 🔗 SOS Provider Chain
    participant FCM as 🔔 Firebase FCM
    participant WA as 💬 WhatsApp API
    participant SMS as 📱 Twilio SMS
    participant EMAIL as 📧 Gmail REST API
    actor Caretaker as 👨‍👩‍👦 Caretaker / Doctor

    Patient->>Geo: Tap SOS Button → Request Location
    Geo->>Geo: tryBrowserGPS() ← 5 second timeout
    alt GPS Succeeds
        Geo-->>FE: { lat, lng } from browser GPS
    else GPS Fails / Denied
        Geo->>Geo: tryIPGeolocation() → fetch('https://ipwho.is/')
        Geo-->>FE: { lat, lng, city } from IP lookup
    end

    FE->>BE: POST /api/v1/emergency/sos\n{ patient_id, lat, lng, timestamp }
    BE->>DB: Save SOSEvent record\n{ event_id, coordinates, status="sent" }
    BE->>BE: get_sos_provider()\nRead SOS_PROVIDER env var

    BE->>Chain: dispatch_sos(event)

    alt SOS_PROVIDER = "firebase"
        Chain->>FCM: messaging.send()\n{ title: "SEIZURE ALERT", token: device_token }
        FCM-->>Caretaker: Push Notification (< 1 second)
    else SOS_PROVIDER = "whatsapp"
        Chain->>WA: POST graph.facebook.com/v19.0/.../messages\n{ to: phone, body: sos_message + maps_link }
        WA-->>Caretaker: WhatsApp Message
    else SOS_PROVIDER = "twilio"
        Chain->>SMS: POST api.twilio.com/.../Messages\n{ To: phone, Body: sos_message }
        SMS-->>Caretaker: SMS Text Message
    else default (email)
        Chain->>EMAIL: GET oauth2.googleapis.com/token → access_token\nPOST gmail.googleapis.com/.../send\n{ MIME email with maps_link }
        EMAIL-->>Caretaker: Email with Google Maps Location Link
    end

    Chain-->>BE: delivery_status
    BE->>DB: Update SOSEvent { status="delivered", provider_used }
    BE-->>FE: { success: true, event_id }
    FE-->>Patient: "✅ Emergency alert sent to your caretakers"
```

---

### ✅ The Google Maps Part (Common Evaluator Question)

```
Inside sos_provider.py:
─────────────────────────────────────────────────
map_link = f"https://maps.google.com/?q={event.latitude},{event.longitude}"

This becomes:
  https://maps.google.com/?q=33.6938,73.0651

No API key. No SDK. Just a URL with coordinates embedded.
When the caretaker taps the link → Google Maps opens to that exact pin.
─────────────────────────────────────────────────
```

---

## DIAGRAM 4 — RAG AI Assistant Architecture (MiniLM + GPT-4o-mini)

> **What to say:**
> *"Our AI epilepsy assistant is not an LLM that makes things up. It uses Retrieval-Augmented Generation — meaning it only answers from verified medical sources: WHO, CDC, ILAE, NICE, and NHS guidelines. This diagram shows exactly how that works."*

```mermaid
flowchart LR
    subgraph OFFLINE["🔧 OFFLINE PHASE (One-time Setup — rag_ingestion.py)"]
        direction TB
        DOCS["Medical Documents\n• WHO Epilepsy Guidelines\n• CDC Seizure Facts\n• ILAE Classification\n• NICE Clinical Guidelines\n• NHS Patient Guides"]
        CHUNK["Text Chunking\n• Split into 256-token passages\n• Preserve document context"]
        EMBED["MiniLM L6-v2 Encoder\n• sentence-transformers library\n• 384-dimensional vector per chunk\n• Runs locally on our server"]
        VIDX["Vector Index\n• .npy file\n• Stored on AWS S3\n• Loaded into RAM on boot"]
        DOCS --> CHUNK --> EMBED --> VIDX
    end

    subgraph ONLINE["⚡ ONLINE PHASE (Every User Question — /api/v1/rag)"]
        direction TB
        Q["User Types Question\ne.g. 'Can I drive with epilepsy?'"]
        QE["Encode Question\nMiniLM L6-v2\n384-dim vector\n(same model as indexing)"]
        SEARCH["Cosine Similarity Search\nFind Top-3 most relevant chunks\nfrom the vector index"]
        PROMPT["Build LLM Prompt\nContext: [chunk1 + chunk2 + chunk3]\nQuestion: [user question]\nRule: Answer only from context"]
        LLM["OpenAI API\ngpt-4o-mini\nGenerates final answer\nGrounded in retrieved text"]
        SAFE["Safety Filter\n• No diagnosis claims\n• No medication dosing\n• Add 'consult your doctor' caveat"]
        ANS["Answer Returned to User\nSourced from WHO/CDC/ILAE\nWith safety disclaimer"]

        Q --> QE --> SEARCH --> PROMPT --> LLM --> SAFE --> ANS
    end

    VIDX -.->|"loaded at startup\nvector_warmup.py"| SEARCH

    style OFFLINE fill:#f0f4ff
    style ONLINE fill:#fff4f0
    style LLM fill:#e74c3c,color:#fff
    style EMBED fill:#3498db,color:#fff
```

---

### ✅ Why RAG and Not Fine-Tuning?

| Approach | Why We Did NOT Use It |
|----------|----------------------|
| **Fine-tuning an LLM** | Requires 10,000s of labeled Q&A pairs; risks hallucinations; expensive |
| **Pure LLM (no retrieval)** | LLMs hallucinate medical facts; not safe for clinical use |
| **Our RAG approach** | ✅ All answers trace back to real documents; safe; no training data needed |

---

## DIAGRAM 5 — Database Schema Overview (Entity Relationships)

> **What to say:**
> *"Our PostgreSQL database has 18 tables. This ER diagram shows the core entities and how they relate. At the center is the User — every other entity links back to a user."*

```mermaid
erDiagram
    USER {
        uuid id PK
        string email UK
        string hashed_password
        enum role "patient|doctor|caretaker|admin"
        bool is_active
        bool is_verified
        timestamp created_at
    }

    PATIENT_PROFILE {
        uuid id PK
        uuid user_id FK
        string full_name
        date date_of_birth
        string diagnosis_type
        string emergency_contact_phone
        string emergency_contact_name
    }

    DOCTOR_PROFILE {
        uuid id PK
        uuid user_id FK
        string full_name
        string specialization
        string license_number
        string hospital_affiliation
    }

    CARETAKER_PROFILE {
        uuid id PK
        uuid user_id FK
        string full_name
        string relation_to_patient
        string phone_number
    }

    CARE_NETWORK {
        uuid id PK
        uuid patient_id FK
        uuid connected_user_id FK
        enum role "doctor|caretaker"
        enum status "pending|accepted|rejected"
        timestamp connected_at
    }

    EEG_SESSION {
        uuid id PK
        uuid patient_id FK
        string s3_key
        string original_filename
        enum status "queued|processing|done|failed"
        int duration_seconds
        int channel_count
        float sampling_rate
        timestamp uploaded_at
    }

    PREDICTION {
        uuid id PK
        uuid session_id FK
        bool seizure_detected
        float probability_score
        string dominant_lobe
        json lobe_scores
        json window_probabilities
        timestamp created_at
    }

    EMERGENCY_EVENT {
        uuid id PK
        uuid patient_id FK
        float latitude
        float longitude
        string city
        string sos_provider_used
        enum status "sent|delivered|failed"
        timestamp triggered_at
    }

    MEDICATION {
        uuid id PK
        uuid patient_id FK
        string drug_name
        string dosage
        string frequency
        date start_date
        date end_date
    }

    CLINICAL_DOCUMENT {
        uuid id PK
        uuid patient_id FK
        uuid session_id FK
        string document_type
        string s3_key
        string download_url
        timestamp generated_at
    }

    RAG_CONVERSATION {
        uuid id PK
        uuid user_id FK
        string question
        text answer
        json retrieved_chunks
        float confidence_score
        timestamp created_at
    }

    RECOMMENDATION {
        uuid id PK
        uuid patient_id FK
        string category "sleep|diet|exercise|stress"
        string recommendation_text
        string rule_trigger
        timestamp created_at
    }

    %% Relationships
    USER ||--o| PATIENT_PROFILE : "has"
    USER ||--o| DOCTOR_PROFILE : "has"
    USER ||--o| CARETAKER_PROFILE : "has"
    PATIENT_PROFILE ||--o{ CARE_NETWORK : "connected to"
    PATIENT_PROFILE ||--o{ EEG_SESSION : "uploads"
    EEG_SESSION ||--o{ PREDICTION : "produces"
    EEG_SESSION ||--o{ CLINICAL_DOCUMENT : "generates"
    PATIENT_PROFILE ||--o{ EMERGENCY_EVENT : "triggers"
    PATIENT_PROFILE ||--o{ MEDICATION : "has"
    PATIENT_PROFILE ||--o{ RECOMMENDATION : "receives"
    USER ||--o{ RAG_CONVERSATION : "asks"
```

---

### ✅ Key Database Facts for Evaluators

| Fact | Detail |
|------|--------|
| **Total tables** | 18 (includes audit_log, model_version, ai_report, etc.) |
| **ORM** | SQLAlchemy 2.0 — async sessions |
| **Migrations** | Alembic — every schema change is versioned |
| **Hosting** | Railway.app managed PostgreSQL |
| **Primary keys** | UUID (not integer) — secure, globally unique |
| **Relationships** | All foreign keys enforced at DB level |

---

## DIAGRAM 6 — Component Interaction Overview (How All Parts Talk)

> **What to say:**
> *"This shows the runtime communication pattern — how each component in the system talks to the others, what protocol it uses, and what flows between them."*

```mermaid
flowchart TD
    subgraph CLIENT["Browser Client"]
        RQ["TanStack Query\nAuto-refresh + caching"]
        AX["Axios Instance\nJWT attach\nRefresh queue"]
        RQ --> AX
    end

    subgraph GATEWAY["API Gateway Layer\nFastAPI on Railway"]
        CORS["CORS Middleware\nVercel domain allowed"]
        RATE["Rate Limiter\nRedis-backed\nper-user limits"]
        IDEM["Idempotency Middleware\nPrevents double EEG jobs\nX-Idempotency-Key header"]
        SEC["Security Headers\nHSTS, CSP, X-Frame"]
        JWT["JWT Auth\nHS256 signed tokens\n15min access / 7day refresh"]
    end

    subgraph WORKERS["Async Processing"]
        RQUEUE["Redis Job Queue"]
        WORKER["eeg_worker.py\nBackground process"]
        ONNX["ONNX Runtime\nIn-process C++ engine\nNo GPU needed"]
    end

    subgraph STORAGE["Persistent Storage"]
        PG2["PostgreSQL\nAll structured data\nAsync SQLAlchemy"]
        S3B["AWS S3 Bucket\nBinary files\nSigned URLs (15 min TTL)"]
        RSTORE["Redis Store\nRate limit counters\nJob metadata"]
    end

    AX -->|"HTTPS REST\nBearer Token"| CORS
    CORS --> RATE --> IDEM --> SEC --> JWT

    JWT -->|"Authenticated Request"| HANDLER["Route Handler\n/api/v1/..."]
    HANDLER -->|"Write job"| RQUEUE
    RQUEUE -->|"Dequeue"| WORKER
    WORKER -->|"Run model"| ONNX
    ONNX -->|"Probabilities"| WORKER
    WORKER -->|"Write results"| PG2
    WORKER -->|"Read EDF"| S3B

    HANDLER -->|"Read/Write"| PG2
    HANDLER -->|"Upload/Download"| S3B
    HANDLER -->|"Rate check"| RSTORE
```

---

## QUICK REFERENCE — Architecture in 30 Seconds

> **For evaluators who want a summary:**

```
FRONTEND (React/Vercel)
    → sends HTTPS requests with JWT token to →
BACKEND (FastAPI/Railway)
    → stores files in AWS S3
    → stores data in PostgreSQL
    → queues EEG jobs via Redis
    → worker runs ONNX model on EEG → saves seizure predictions
    → SOS button triggers provider chain (Firebase/WhatsApp/Twilio/Gmail)
    → RAG chat encodes question with MiniLM → retrieves from vector index → asks GPT-4o-mini
    → PDF report generated with FPDF2 → stored in S3 → download link given to doctor
```

---

## KEY TECHNOLOGY DECISIONS TABLE

| Decision | What We Chose | Why |
|----------|------------|-----|
| **Backend framework** | FastAPI | Async-native, auto-generates OpenAPI docs, Python ecosystem |
| **Frontend framework** | React 18 + TypeScript | Type safety, component reuse, Vite for fast builds |
| **Model format** | ONNX | Runs on CPU; portable; no TensorFlow/PyTorch required in production |
| **EEG library** | MNE-Python | Gold standard in neuroscience; handles all EDF formats |
| **Database** | PostgreSQL | ACID compliant; relational joins; async driver (asyncpg) |
| **File storage** | AWS S3 | Railway is ephemeral; S3 persists files forever |
| **Job queue** | Redis Queue | Decouple EEG processing from HTTP request lifetime |
| **RAG model** | MiniLM L6-v2 | 384-dim; runs locally; fast; good semantic similarity |
| **LLM for RAG** | GPT-4o-mini | \$0.15/1M tokens; good at summarization; cost-effective |
| **PDF generation** | FPDF2 (Latin-1) | Lightweight; pure Python; no external renderer |
| **Deployment** | Railway + Vercel | Zero DevOps; Railway for backend, Vercel for frontend CDN |

---

*Document generated for FYP Defense | EpiCare v1.0 | November 2026*
