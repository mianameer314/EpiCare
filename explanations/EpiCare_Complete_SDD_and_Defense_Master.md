# EpiCare: Software Design Specification & Technical Defense Master Document

**Project Title:** EpiCare — Automated Neurological EEG Seizure Detection, Spatial Lobe Localization, and Intelligent Care Ecosystem  
**Course Code:** CSC498 / SDP-I / Final Year Project (COMSATS University Islamabad)  
**Author / Presenter:** FA23-BAI-021 & Team  
**Live Application URL:** [https://epi-care-v1.vercel.app/dashboard](https://epi-care-v1.vercel.app/dashboard)  
**Evaluator Demo Credentials:** `opsigma089@gmail.com` / `Opsigma@123`  
**Repository Source:** FastAPI Python 3.11/3.14 Backend + React 18 / TypeScript Frontend + ONNX Serving Engine  

---

## 1. Deep Scientific & Technical Glossary: "What Does It Actually Mean?"

When evaluators point to the summary statement:
> *"Our system ingests clinical EDF/CSV EEG recordings of any duration, harmonizes them to the international 19-channel 10–20 montage, runs a frozen cross-domain 2D SE-Residual CNN via ONNX Runtime for seizure detection, computes physical electrode RMS power for anatomical lobe localization, and connects Patients, Doctors, Caretakers, and Admins in a role-based care network—backed by an evidence-grounded MiniLM RAG assistant, deterministic lifestyle recommender, 2-page clinical PDF dossier export, and multi-channel Emergency SOS."*

Use this exact technical vocabulary to explain every single term:

| Technical Term | What It Actually Is in EpiCare | Why It Is Used & Clinical Rationale | Exact Source File Reference |
| :--- | :--- | :--- | :--- |
| **EDF (European Data Format)** | A standard medical format (`.edf`) storing digitized multichannel biosignals, sampling frequencies, digital/physical minimums and maximums, and patient header metadata. | Hospitals record scalp EEGs in EDF. EpiCare reads both European Data Format (`.edf`) and tabular voltage arrays (`.csv`). | [`eeg_reader.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/eeg_reader.py) |
| **10–20 International Montage** | An internationally recognized anatomical standard (10% and 20% distances between cranial skull landmarks: Nasion, Inion, Preauricular points) placing electrodes systematically over the brain cortex. | Raw hospital EEG files have varying electrode counts (16 to 32 leads) and naming aliases (`T3` vs `T7`, `T5` vs `P7`). We harmonize them to the **19 canonical leads**: `FP1, FP2, F7, F8, F3, F4, T3, T4, C3, C4, T5, T6, P3, P4, O1, O2, FZ, CZ, PZ`. | [`channel_mapper.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/channel_mapper.py#L34-L50) |
| **Bipolar-to-Referential Graph Reconstruction** | A graph Laplacian transformation that converts differential bipolar channel pairs (e.g., `FP1-F7`, `F7-T3`) back to single-ended referential electrode potentials against a virtual zero-mean common average. | Many clinical EEG sessions are recorded in the "double-banana" bipolar longitudinal montage. The neural network requires uniform referential electrode potentials. | [`channel_mapper.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/channel_mapper.py#L180-L245) |
| **Common Average Reference (CAR)** | Subtracting the instantaneous spatial mean voltage across all active electrodes at each time step: $V_i^{CAR}(t) = V_i(t) - \frac{1}{M}\sum_{k=1}^M V_k(t)$. | Removes broad ambient electrical noise, muscle artifacts, and reference electrode bias without distorting localized focal epileptic spikes. | [`eeg_preprocessing.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/eeg_preprocessing.py#L220-L240) |
| **STFT (Short-Time Fourier Transform)** | Dividing continuous non-stationary EEG signals into short 10-second sliding windows, applying a Hamming window function ($N_{perseg}=256, N_{overlap}=128$), and calculating discrete Fourier transforms to extract time-varying spectral density: $X(\tau, \omega) = \int_{-\infty}^{\infty} x(t) w(t-\tau) e^{-j\omega t} dt$. | Converts 1D voltage fluctuations into a 2D time-frequency spectrogram tensor `[1, 70, 19]` (70 frequency bins from 1–70 Hz over 19 discrete time frames). Captures characteristic epileptic spike-and-wave rhythmicity ($3\text{ Hz}$ absence patterns, high-frequency fast activity). | [`eeg_preprocessing.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/eeg_preprocessing.py#L310-L370) |
| **2D SE-Residual CNN (Squeeze-and-Excitation ResNet)** | A deep 2D Convolutional Neural Network incorporating identity skip connections (Residual blocks) augmented by channel-wise attention (Squeeze-and-Excitation blocks). | Traditional CNNs treat all feature maps equally. SE blocks use Global Average Pooling followed by a 2-layer MLP bottleneck with sigmoid activation to dynamically weight and recalibrate informative frequency-time patterns while suppressing background noise. | [`Summarize Model Selection.pdf`](file:///E:/BS_INTERN/EpiCare/explanations/Summarize%20Model%20Selection.pdf#page=8) |
| **Cross-Domain Consolidation (Phase 12)** | A transfer-learning consolidation strategy where a model pre-trained on TUH EEG is fine-tuned on Siena Scalp EEG using a 50:50 interleaved experience replay buffer with frozen early spatial feature representations. | Solves **Catastrophic Forgetting** and domain distribution shift. Prevents the neural network from over-specializing on a single hospital's recording apparatus. | [`Summarize Model Selection.pdf`](file:///E:/BS_INTERN/EpiCare/explanations/Summarize%20Model%20Selection.pdf#page=18-page=21) |
| **Frozen Model Artifact** | A production model (`model.onnx`) whose architecture, weights, thresholds (`0.30`), and causal aggregation policies (`window=3`) are locked, immutable, and checksum-verified (`checksum.txt`). | Guarantees reproducibility and regulatory safety. The backend never fine-tunes or modifies neural weights at runtime, avoiding runtime non-determinism. | [`models/seizure_detector/versions/v1/`](file:///E:/BS_INTERN/EpiCare/backend/models/seizure_detector/versions/v1/) |
| **ONNX Runtime (Open Neural Network Exchange)** | A high-performance inference engine developed by Microsoft and the Linux Foundation that executes optimized cross-platform computational graphs. | Decouples training from serving. The backend server does not require heavy PyTorch, CUDA, or compiler dependencies; it runs sub-50ms CPU inferences using lightweight ONNX C++ binaries. | [`inference.py`](file:///E:/BS_INTERN/EpiCare/backend/app/ml/inference.py#L24-L66) |
| **Physical Electrode RMS Power** | Root Mean Square voltage calculated per electrode lead over 10s windows: $\text{RMS}_k = \sqrt{\frac{1}{T}\sum_{t=1}^T (V_k(t))^2}$. | Decouples temporal spectrogram dimensions from physical skull coordinates, calculating true physical microvolt ($\mu\text{V}$) electrical discharge at each individual scalp electrode. | [`eeg_preprocessing.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/eeg_preprocessing.py#L480-L515) |
| **Anatomical Lobe Localization** | Mapping the 19 physical electrode RMS power levels during detected seizure windows to 5 anatomical brain regions: **Frontal** (`FP1, FP2, F7, F8, F3, F4, FZ`), **Temporal** (`T3, T4, T5, T6`), **Central** (`C3, C4, CZ`), **Parietal** (`P3, P4, PZ`), and **Occipital** (`O1, O2`), plus Left vs. Right hemisphere lateralization. | Informs physicians whether an epileptic event is focal (e.g., Left Temporal Lobe Epilepsy) or generalized, directly guiding pharmacological or surgical treatment pathways. | [`spatial_localization.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/spatial_localization.py#L14-L120) |
| **MiniLM RAG (Retrieval-Augmented Generation)** | An evidence-grounded information retrieval system utilizing `sentence-transformers/all-MiniLM-L6-v2` (384-dimensional dense vector embeddings) paired with frozen clinical guideline chunks (WHO, CDC, ILAE, NICE, NHS). | Prevents LLM hallucinations. The clinical assistant retrieves verified medical facts and programmatically enforces guardrails against prescribing drugs or diagnosing users. | [`rag_runtime/service.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/rag_runtime/service.py) |
| **Deterministic Rule Recommender** | An expert system evaluating a patient's historical snapshot (`PatientFeatureSnapshot`) against structured rules (e.g., 7-day sleep average $<7\text{h}$, missed AED medication doses $>20\%$, stress score $\ge 7/10$). | Delivers deterministic, auditable, explainable lifestyle insights with strict cooldown periods, eliminating black-box uncertainty for patient safety. | [`recommender.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/recommender.py#L69-L160) |
| **Latin-1 Clean Clinical Dossier PDF** | A 2-page print-ready outpatient medical document formatted via `fpdf2`, featuring typography normalization (`_safe_latin1()`) that converts complex Unicode and emojis into clean ASCII. | Generates standardized, formatted clinical records that clinicians can review in outpatient consultations without software crashes caused by unencodable characters. | [`pdf_report.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/pdf_report.py#L48-L65) |
| **Multi-Channel Emergency SOS** | A fail-safe emergency dispatch engine integrating a 3-tier location resolver (GPS $\to$ Cache $\to$ IP) with 4 broadcast channels: Firebase Cloud Messaging (FCM Push), Meta WhatsApp Business API, Twilio SMS, and SMTP HTML emails with 1-tap Google Maps routing. | Ensures that when an acute crisis or status epilepticus occurs, caregivers and emergency contacts receive immediate actionable alerts regardless of cellular or push notification disruptions. | [`sos_provider.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/sos_provider.py#L150-L320) |

---

## 2. SDD Architectural & Process Flow Diagrams (Rubric CLO-3 & CLO-5)

### Diagram 1: Architectural Box and Line Diagram (Multi-Tier Architecture Pattern)
Illustrates the physical and logical boundaries of the system across the client browser, API gateway, asynchronous queue worker, and third-party healthcare cloud services.

```mermaid
flowchart TB
    classDef clientTier fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4;
    classDef gatewayTier fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#bfdbfe;
    classDef workerTier fill:#3b0764,stroke:#c084fc,stroke-width:2px,color:#e9d5ff;
    classDef persistenceTier fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#a7f3d0;
    classDef externalTier fill:#450a0a,stroke:#f87171,stroke-width:2px,color:#fecaca;

    subgraph PresentationTier ["1. Presentation Layer (Vercel Edge SPA)"]
        A1["Patient Portal (Bento Dashboard)"]:::clientTier
        A2["Doctor Workspace (PMDC Verified)"]:::clientTier
        A3["Caretaker Console (Proxy Manager)"]:::clientTier
        A4["Admin Console (Audit & Verification)"]:::clientTier
    end

    subgraph GatewayTier ["2. Application Gateway Layer (FastAPI Micro-Monolith)"]
        B1["JWT Auth & Cookie Session Manager"]:::gatewayTier
        B2["RBAC & Care Network Proxy Firewall"]:::gatewayTier
        B3["EEG Ingestion & Stream Validator"]:::gatewayTier
        B4["Clinical RAG Engine (MiniLM + LLM Guard)"]:::gatewayTier
        B5["Deterministic Rule-Based Recommender"]:::gatewayTier
        B6["PDF Dossier Export Engine (fpdf2)"]:::gatewayTier
        B7["Multi-Tier Emergency SOS Dispatcher"]:::gatewayTier
    end

    subgraph AsynchronousTier ["3. Background Compute Layer (Redis Task Worker)"]
        C1["Redis Job Broker (RQ / Custom Poller)"]:::workerTier
        C2["10-20 Montage Harmonizer (19 Leads)"]:::workerTier
        C3["Signal Preprocessor (STFT + RMS Matrix)"]:::workerTier
        C4["ONNX Inference Engine (Phase 12 Model)"]:::workerTier
        C5["Anatomical Lobe Localization Service"]:::workerTier
    end

    subgraph DataStorageTier ["4. Persistence & Storage Layer"]
        D1[("PostgreSQL 15 Relational DB (Railway)")]:::persistenceTier
        D2[("pgvector (384-D Guideline Embeddings)")]:::persistenceTier
        D3[("AWS S3 Bucket (s3v4 Signed Storage)")]:::persistenceTier
    end

    subgraph ExternalServicesTier ["5. External Healthcare & Dispatch Services"]
        E1["Firebase Cloud Messaging (FCM Push)"]:::externalTier
        E2["WhatsApp Business Cloud API"]:::externalTier
        E3["Twilio Programmable SMS API"]:::externalTier
        E4["Google Geolocation & Maps API"]:::externalTier
        E5["SMTP High-Priority Mail Relay"]:::externalTier
    end

    %% Connections
    PresentationTier -->|HTTPS / WSS / Secure Cookies| GatewayTier
    GatewayTier -->|Enqueue Compute Jobs| C1
    C1 --> C2 --> C3 --> C4 --> C5
    GatewayTier -->|Query / Mutate| D1
    GatewayTier -->|Vector Similarity| D2
    GatewayTier -->|Stream Uploads| D3
    C5 -->|Write Predictions| D1
    C3 -->|Fetch Raw Bytes| D3
    B7 --> ExternalServicesTier
```

---

### Diagram 2: Data Flow Diagram (DFD) — Level 0 (Context Level)
Shows how the external entities (Patient, Doctor, Caretaker, Admin, External Telephony Gateways) interact with the central EpiCare System boundary.

```mermaid
flowchart LR
    classDef entity fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#c7d2fe;
    classDef process fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4;
    classDef external fill:#450a0a,stroke:#f87171,stroke-width:2px,color:#fecaca;

    P["Patient"]:::entity
    D["Neurologist / Doctor"]:::entity
    C["Caretaker"]:::entity
    A["System Admin"]:::entity
    EXT["Notification Providers<br/>(Twilio / WhatsApp / FCM)"]:::external

    SYS(("EpiCare Core System<br/>(v1.0)")):::process

    P -->|Raw EDF/CSV, Daily Meds, Triggers, SOS| SYS
    SYS -->|Seizure Predictions, Lobe Localization, Care Insights, PDF Dossier| P

    D -->|PMDC Verification, Prescriptions, Diagnostic Review| SYS
    SYS -->|Patient History, Waveforms, Spectrograms, Dossiers| D

    C -->|Proxy Logs, Emergency Contact Updates| SYS
    SYS -->|Real-Time SOS Alerts, Medication Compliance| C

    A -->|Doctor Verification Approvals, System Toggles| SYS
    SYS -->|Audit Logs, Platform Health Metrics| A

    SYS -->|SMS, WhatsApp Templates, Push Payloads| EXT
```

---

### Diagram 3: Data Flow Diagram (DFD) — Level 1 (Decomposed Core Processes)
Decomposes the primary processes inside EpiCare: Authentication, File Ingestion, Signal Processing, Storage, and Emergency Dispatch.

```mermaid
flowchart TD
    classDef proc fill:#042f2e,stroke:#14b8a6,stroke-width:2px,color:#5eead4;
    classDef store fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#bfdbfe;
    classDef entity fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#c7d2fe;

    User["User (Patient / Doctor)"]:::entity

    P1["1.0 Auth & RBAC Verifier"]:::proc
    P2["2.0 EEG Validation & Upload Streamer"]:::proc
    P3["3.0 10-20 Montage Harmonizer"]:::proc
    P4["4.0 Spectral & RMS Signal Extractor"]:::proc
    P5["5.0 ONNX Seizure Inference"]:::proc
    P6["6.0 Anatomical Lobe Localizer"]:::proc
    P7["7.0 SOS Crisis Dispatcher"]:::proc

    D1[("User & Network DB")]:::store
    D2[("AWS S3 File Store")]:::store
    D3[("EEG Session & Predictions DB")]:::store
    D4[("Emergency Contacts DB")]:::store

    User -->|Credentials| P1
    P1 <-->|Validate Roles| D1

    User -->|Raw EDF/CSV File| P2
    P2 -->|Save Validated Artifact| D2
    P2 -->|Create Pending Session| D3

    D2 -->|Fetch Raw Stream| P3
    P3 -->|19 Canonical Leads| P4
    P4 -->|STFT Tensor [N,1,70,19]| P5
    P4 -->|RMS Matrix [N,19]| P6

    P5 -->|Probabilities + Window Mask| P6
    P5 -->|Seizure Trajectory| D3
    P6 -->|Lobe Energy Scores| D3

    User -->|Trigger Emergency SOS| P7
    P7 <-->|Fetch Contacts| D4
    P7 -->|Broadcast SMS/WhatsApp/Push/Email| User
```

---

### Diagram 4: Entity-Relationship Diagram (ERD — Core Relational Schema)
Reflects the exact SQLAlchemy models and relational schema implemented in [`backend/app/models/`](file:///E:/BS_INTERN/EpiCare/backend/app/models/).

```mermaid
erDiagram
    USERS ||--o| PATIENT_PROFILES : "has profile"
    USERS ||--o| DOCTOR_PROFILES : "has profile"
    USERS ||--o| CARETAKER_PROFILES : "has profile"
    
    USERS ||--o{ PATIENT_DOCTOR_NETWORKS : "patient"
    DOCTOR_PROFILES ||--o{ PATIENT_DOCTOR_NETWORKS : "doctor"
    
    USERS ||--o{ PATIENT_CARETAKER_NETWORKS : "patient"
    CARETAKER_PROFILES ||--o{ PATIENT_CARETAKER_NETWORKS : "caretaker"

    USERS ||--o{ EEG_SESSIONS : "owns"
    EEG_SESSIONS ||--o| PREDICTIONS : "generates"
    PREDICTIONS ||--o| AI_REPORTS : "summarizes"

    USERS ||--o{ MEDICATIONS : "prescribed for"
    MEDICATIONS ||--o{ MEDICATION_SCHEDULES : "has windows"
    MEDICATIONS ||--o{ MEDICATION_LOGS : "adherence entries"

    USERS ||--o{ LIFESTYLE_LOGS : "records"
    USERS ||--o{ SLEEP_LOGS : "records"
    USERS ||--o{ TRIGGER_LOGS : "records"
    USERS ||--o{ RECOMMENDATIONS : "receives"

    USERS ||--o{ EMERGENCY_CONTACTS : "configures"
    USERS ||--o{ SOS_EVENTS : "triggers"

    USERS {
        int id PK
        string email UK
        string hashed_password
        enum role "PATIENT, DOCTOR, CARETAKER, ADMIN"
        boolean is_active
        boolean is_verified
        datetime created_at
    }

    PATIENT_PROFILES {
        int id PK
        int user_id FK
        date date_of_birth
        string gender
        string emergency_notes
        string blood_group
    }

    EEG_SESSIONS {
        int id PK
        int user_id FK
        string original_filename
        string storage_key
        enum status "UPLOADED, QUEUED, VALIDATING, PREPROCESSING, INFERENCE_RUNNING, COMPLETED, FAILED"
        float duration_seconds
        int sampling_rate
        int total_windows
    }

    PREDICTIONS {
        int id PK
        int session_id FK
        float seizure_probability
        boolean has_seizure
        json probabilities_curve
        json lobe_localization
        string dominant_lobe
        string dominant_hemisphere
        int model_version_id FK
    }

    MEDICATIONS {
        int id PK
        int user_id FK
        int prescribed_by_doctor_id FK
        string name
        string dosage
        string frequency "BID, TID, QID"
        boolean is_active
    }

    EMERGENCY_CONTACTS {
        int id PK
        int user_id FK
        string name
        string relationship
        string phone_number
        string email
        int priority_order
    }

    SOS_EVENTS {
        int id PK
        int user_id FK
        float latitude
        float longitude
        string location_source "GPS, CACHE, IP"
        json channel_dispatch_status
        datetime created_at
    }
```

---

### Diagram 5: Comprehensive Class Diagram (Object-Oriented Backend Layer)
Shows how FastAPI dependencies, database models, ML loaders, and domain services interact cleanly.

```mermaid
classDiagram
    class EegSessionService {
        +upload_file(file: UploadFile, user: User): EegSession
        +queue_analysis(session_id: int): JobOut
        +get_session(session_id: int): EegSession
        +stream_spectrogram(session_id: int): bytes
    }

    class ChannelMapper {
        +CANONICAL_CHANNELS: list[str]
        +inspect_montage_style(labels: list): str
        +harmonize_signal(raw_data, labels): ndarray
        +reconstruct_bipolar_to_referential(data): ndarray
    }

    class PreprocessingEngine {
        +CONTRACT_SAMPLING_RATE: int = 256
        +WINDOW_SECONDS: int = 10
        +bandpass_filter(data, low, high): ndarray
        +notch_filter(data, freq): ndarray
        +common_average_reference(data): ndarray
        +compute_stft_spectrogram(windows): ndarray
        +extract_physical_rms_power(raw_leads): ndarray
    }

    class OnnxInferenceEngine {
        -session: ort.InferenceSession
        -config: ModelConfig
        +predict(spectrogram_windows: ndarray): list[float]
        +apply_causal_temporal_policy(probs, window=3): ndarray
    }

    class SpatialLocalizationService {
        +CHANNEL_ANATOMY: dict
        +compute_spatial_localization(spectrogram, probabilities, threshold=0.30): dict
        -aggregate_lobe_powers(channel_energy): dict
    }

    class EmergencySosService {
        +resolve_location(coords): Location
        +dispatch_multi_channel(patient, event): DispatchSummary
        -send_fcm_push()
        -send_whatsapp()
        -send_twilio_sms()
        -send_html_email()
    }

    EegSessionService --> ChannelMapper : uses
    EegSessionService --> PreprocessingEngine : uses
    EegSessionService --> OnnxInferenceEngine : invokes
    EegSessionService --> SpatialLocalizationService : invokes
    EmergencySosService ..> EegSessionService : triggers on crisis
```

---

### Diagram 6: State Transition Diagram (End-to-End EEG Life Cycle)
Covers all terminal and retryable transitions, including handling of invalid leads, NaN signals, and unreadable headers.

```mermaid
stateDiagram-v2
    [*] --> UPLOADED : User uploads EDF/CSV via /eeg/upload
    
    UPLOADED --> QUEUED : Analysis requested via /analyze
    QUEUED --> VALIDATING : Worker picks job from Redis queue
    
    VALIDATING --> INVALID : Header corrupt / Sampling rate < 64Hz
    VALIDATING --> PREPROCESSING : File valid, channels identified
    
    PREPROCESSING --> FAILED : Zero leads matched / Matrix non-invertible
    PREPROCESSING --> INFERENCE_RUNNING : STFT [N,1,70,19] & RMS [N,19] generated
    
    INFERENCE_RUNNING --> COMPLETED : ONNX outputs finite probabilities
    INFERENCE_RUNNING --> FAILED : NaN/Inf numerical explosion in tensor
    
    INVALID --> QUEUED : User triggers re-analysis after fix
    FAILED --> QUEUED : Retry job execution
    
    COMPLETED --> [*] : Persisted to PostgreSQL
```

---

## 3. Core Algorithms & Scientific Pseudocode (Rubric CLO-3 & CLO-4)

### Algorithm 1: 10–20 Montage Harmonization & Physical RMS Voltage Matrix Construction
*Location:* [`eeg_preprocessing.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/eeg_preprocessing.py) and [`channel_mapper.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/channel_mapper.py)

```python
"""
ALGORITHM 1: EEG Standard Montage Harmonization and Dual-Representation Pipeline
Input: Raw EEG bytes (EDF/CSV), input sampling frequency Fs
Output: 
  - Spectrogram Tensor X_stft in R^[N, 1, 70, 19]
  - Physical Electrode RMS Power Matrix X_rms in R^[N, 19]
"""
Algorithm HarmonizeAndPreprocessEEG(file_stream):
    1. Read channel headers and raw voltage matrix V_raw in R^[C_raw, T_raw]
    2. If MontageStyle(V_raw) is BIPOLAR:
           Construct adjacency incidence matrix A in R^[C_raw, 19]
           V_referential = SolveGraphLaplacian(A, V_raw)
       Else:
           Map input channel aliases to 19 Canonical Leads (FP1..PZ)
           Impute missing contralateral channels via symmetric lead interpolation
           V_referential in R^[19, T_raw]

    3. Resample V_referential from Fs to 256 Hz using polyphase rational filtering:
           V_256 = resample_poly(V_referential, up=256, down=Fs)

    4. Zero-phase bandpass filter (0.5 Hz - 70 Hz Butterworth, 4th order):
           V_filtered = sosfiltfilt(sos_bandpass, V_256, axis=1)

    5. Powerline interference rejection:
           Estimate peak power at 50 Hz and 60 Hz via Welch periodogram
           Apply notch filter at dominant harmonic (50 Hz or 60 Hz)

    6. Common Average Reference (CAR):
           For each time sample t in 1..T:
               V_filtered[:, t] = V_filtered[:, t] - mean(V_filtered[:, t])

    7. Partition continuous signal into non-overlapping 10-second epochs (N windows):
           Each window W_i has shape [19, 2560]
           
    8. For each window W_i (i = 1 to N):
           a. Compute lead-specific physical RMS power:
                  RMS[i, c] = sqrt( (1 / 2560) * sum_{t=1}^{2560} (W_i[c, t])^2 )
           b. Z-score normalization per channel:
                  Z_i[c, :] = (W_i[c, :] - mean(W_i[c, :])) / (std(W_i[c, :]) + 1e-6)
                  Z_i[c, :] = clip(Z_i[c, :], min=-8.0, max=8.0)
           c. Apply Short-Time Fourier Transform (STFT):
                  S_i[c, :, :] = stft(Z_i[c, :], nperseg=256, noverlap=128, window='hamming')
                  Compute normalized power spectral density across 1-70 Hz bins

    9. Output: X_stft = [N, 1, 70, 19], X_rms = [N, 19]
```

---

### Algorithm 2: Causal Temporal Smoothing & Physical Lobe Spatial Localization
*Location:* [`inference.py`](file:///E:/BS_INTERN/EpiCare/backend/app/ml/inference.py) and [`spatial_localization.py`](file:///E:/BS_INTERN/EpiCare/backend/app/services/spatial_localization.py)

```python
"""
ALGORITHM 2: ONNX Inference, Causal Temporal Smoothing, and Anatomical Lobe Localization
Input: Spectrograms X_stft [N, 1, 70, 19], Physical RMS Matrix X_rms [N, 19]
Output: Binary Seizure Decision, Seizure Epoch Timeline, Lobe Dominance Breakdown
"""
Algorithm InferAndLocalizeSeizure(X_stft, X_rms):
    1. Load frozen Phase 12 ONNX runtime session:
           session = ort.InferenceSession("model.onnx")

    2. Batched neural forward pass (batch_size=96):
           P_raw = session.run("seizure_probability", {"spectrogram": X_stft})
           P_raw is an array of probabilities [p_1, p_2, ..., p_N] in [0, 1]

    3. Causal trailing moving-average smoothing (window w = 3 epochs / 30 seconds):
           For epoch k = 1 to N:
               start_idx = max(1, k - 3 + 1)
               P_smoothed[k] = (1 / (k - start_idx + 1)) * sum_{j=start_idx}^{k} P_raw[j]

    4. Evaluate seizure threshold (frozen threshold theta = 0.30):
           Seizure_Mask = (P_smoothed >= 0.30)
           has_seizure = Any(Seizure_Mask == True)

    5. Spatial Lobe & Hemisphere Energy Accumulation:
           If has_seizure:
               Active_RMS = X_rms[Seizure_Mask] # [K active windows, 19 channels]
           Else:
               Top_25_pct = get_highest_probability_indices(P_smoothed, top_k=N/4)
               Active_RMS = X_rms[Top_25_pct]

           Channel_Energy[c] = Mean_{k}(Active_RMS[k, c]) for c = 1 to 19

    6. Anatomical Lobe Grouping:
           Frontal_Score   = Mean(Channel_Energy[FP1, FP2, F7, F8, F3, F4, FZ])
           Temporal_Score  = Mean(Channel_Energy[T3, T4, T5, T6])
           Central_Score   = Mean(Channel_Energy[C3, C4, CZ])
           Parietal_Score  = Mean(Channel_Energy[P3, P4, PZ])
           Occipital_Score = Mean(Channel_Energy[O1, O2])

           Left_Hemisphere_Score  = Mean(Channel_Energy[FP1, F7, F3, T3, C3, T5, P3, O1])
           Right_Hemisphere_Score = Mean(Channel_Energy[FP2, F8, F4, T4, C4, T6, P4, O2])

    7. Dominance Resolution:
           Dominant_Lobe = ArgMax([Frontal, Temporal, Central, Parietal, Occipital])
           Dominant_Side = "Left" if Left_Score > Right_Score else "Right"

    8. Return {has_seizure, P_smoothed, Dominant_Lobe, Dominant_Side, Channel_Breakdown}
```

---

## 4. Third-Party APIs, SDKs, and External Services (Rubric Table Format)

| Library / API / SDK | Exact Version | Purpose in EpiCare System | Critical Class / Endpoint / Module Used |
| :--- | :--- | :--- | :--- |
| **ONNX Runtime** | `1.17+` | Sub-50ms CPU/Edge inference execution of frozen PyTorch models | `onnxruntime.InferenceSession.run()` |
| **MNE-Python & PyEDFlib** | `1.6+` | Medical EDF header parsing, signal reading, digital filtering | `pyedflib.EdfReader`, `mne.io.read_raw_edf()` |
| **SciPy Signal** | `1.12+` | Digital filter synthesis (Butterworth bandpass, Notch, STFT) | `scipy.signal.sosfiltfilt`, `scipy.signal.stft` |
| **FastAPI** | `0.110+` | High-throughput asynchronous REST API & dependency injection | `fastapi.APIRouter`, `fastapi.Depends`, `Security` |
| **SQLAlchemy** | `2.0+` | Asynchronous ORM and relational schema transaction management | `sqlalchemy.ext.asyncio.AsyncSession`, `select()` |
| **Alembic** | `1.13+` | Version-controlled relational database schema migrations | `alembic.command.upgrade(config, "head")` |
| **Sentence-Transformers** | `2.5+` | Generating 384-dimensional dense embeddings for RAG retrieval | `sentence_transformers.SentenceTransformer("all-MiniLM-L6-v2")` |
| **Boto3 (AWS SDK)** | `1.34+` | Secure S3 object storage with Signature Version 4 (`s3v4`) | `boto3.client("s3", config=Config(signature_version="s3v4"))` |
| **Firebase Admin SDK** | `6.5+` | Cross-platform high-priority crisis push notifications | `firebase_admin.messaging.send(MulticastMessage)` |
| **Twilio Python SDK** | `9.0+` | Automated global emergency SMS alerting | `twilio.rest.Client.messages.create()` |
| **Meta WhatsApp API** | Cloud v18 | Direct instant messaging emergency dispatch with interactive links | `POST https://graph.facebook.com/v18.0/{id}/messages` |
| **FPDF2** | `2.7+` | High-fidelity 2-page outpatient clinical dossier generation | `fpdf.FPDF(orientation='P', unit='mm', format='A4')` |
| **TanStack React Query** | `v5.0+` | Declarative frontend server-state caching and synchronization | `useQuery()`, `useMutation()`, `queryClient.invalidateQueries()` |
| **Axios** | `1.6+` | Frontend HTTP client with automatic JWT token refresh queue | `axios.create()`, `axios.interceptors.response.use()` |

---

## 5. Live Defense Q&A Strategy (Handling Tricky Evaluator Questions)

### Q1: *"You tested a 1D CNN and a 2D CNN. Why not combine them into an ensemble?"*
**Your Confident Defense Answer:**  
> *"We rigorously tested this in **Phase 05** using a late-weighted average ensemble with an optimized decision threshold of `0.71`. The result was a dramatic drop in performance: test AUPRC decreased from `0.3190` in the standalone 2D model down to `0.1462` in the ensemble. The reason is signal-to-noise ratio: the 1D CNN baseline achieved an AUPRC of only `0.0641` and poor sensitivity (`17.70%`). When fused, this weak 1D branch acted as noise contamination against the highly discriminative 2D spectrogram representations. Therefore, based on empirical evidence, we kept the fusion experiment strictly as an ablation study and selected the 2D SE-ResNet as our primary classifier."*

### Q2: *"Why are you reporting AUPRC instead of Accuracy?"*
**Your Confident Defense Answer:**  
> *"Because clinical EEG data suffers from extreme class imbalance. In the TUH EEG corpus, out of `626.7` total hours of recordings, only `4.77` hours represent actual seizures—an imbalance ratio of **~130 to 1**. A trivial dummy model that predicts 'No Seizure' for 100% of windows achieves **99.2% accuracy**, yet is clinically useless and dangerous. Accuracy is a flawed metric in healthcare triage. AUPRC (Area Under the Precision-Recall Curve) directly evaluates how accurately the model identifies rare seizure events without drowning clinicians in false alarms."*

### Q3: *"Can your system diagnose what epilepsy syndrome a patient has?"*
**Your Confident Defense Answer:**  
> *"No, and we have deliberately programmed our system boundaries to never make definitive diagnostic claims. In [`model_config.json`](file:///E:/BS_INTERN/EpiCare/backend/models/seizure_detector/versions/v1/model_config.json) and [`metrics.json`](file:///E:/BS_INTERN/EpiCare/backend/models/seizure_detector/versions/v1/metrics.json), the parameter `clinical_readiness_claim` is explicitly set to `false`. While our model achieved **100% event sensitivity** on CHB-MIT (catching all 31 out of 31 seizures), external evaluation on unseen normal EEG (`EpiEEG`) demonstrated a specificity of `4.70%` due to background artifact sensitivity. EpiCare is engineered as a **Clinical Decision Support & Screening Tool** to assist certified neurologists—not to replace them."*

### Q4: *"How did you prevent the chatbot from hallucinatory medical advice or recommending lethal drug doses?"*
**Your Confident Defense Answer:**  
> *"We implemented a 3-layer safety firewall in [`rag_runtime/`](file:///E:/BS_INTERN/EpiCare/backend/app/services/rag_runtime/):*
> 1. ***Retrieval Boundary:** It only retrieves chunks from a frozen, authenticated knowledge base (`rag04_minilm_frozen_v1`) built exclusively from trusted international clinical guidelines (WHO, CDC, ILAE, NICE, NHS).*
> 2. ***Deterministic Response Router (`router_v3.py`):** Queries involving medication dose changes, drug titration, or emergency status epilepticus bypass LLM generation entirely and return hardcoded, clinically validated safety templates instructing the patient to consult their PMDC-licensed physician or dial emergency services.*
> 3. ***Strict JSON Answer Schema:** The model output is validated via Pydantic to ensure all medical statements map directly to retrieved citation IDs; otherwise, the response is rejected and regenerated."*

---

## 6. Live Demonstration Protocol (Step-by-Step for the Evaluators)

Open the browser at `https://epi-care-v1.vercel.app/dashboard` and execute this sequence:

1. **Step 1: Patient Dashboard Overview**
   - Log in with `opsigma089@gmail.com` / `Opsigma@123`.
   - Show the **Care Pulse Bento Grid**: real-time countdown to the next medication window, adherence streak, and recent seizure log timeline.
2. **Step 2: EEG Analysis & Interactive Waveform/Lobe Inspection**
   - Navigate to `/eeg`.
   - Open a pre-analyzed session or upload a test `.edf` recording.
   - Point to the **Continuous Seizure Probability Timeline** (`0.0` to `1.0` curve).
   - Show the **Dark-Mode STFT Spectrogram** generated from 1–70 Hz frequency bands.
   - Show the **19-Lead Anatomical Lobe Radar Graph**: highlight how the system isolated the seizure focus to the **Temporal** or **Frontal** lobe with Left/Right lateralization.
   - Click **Download Clinical Dossier (PDF)**: show the instant generation of the branded, 2-page print-ready clinical dossier.
3. **Step 3: Medication & Lifestyle Adherence Engine**
   - Navigate to `/medications` and `/lifestyle`.
   - Show how taking a dose updates the 7-day and 30-day compliance percentages and logs timestamped entries in PostgreSQL.
   - Show how logging $<6\text{ hours}$ of sleep automatically triggers a **Care Insight Recommendation** on the dashboard.
4. **Step 4: Clinical AI Chatbot Safety Demonstration**
   - Navigate to `/chat`.
   - **Test 1 (Normal Education):** Ask: *"What should a bystander do during a generalized tonic-clonic seizure?"* $\to$ Show evidence-grounded response cited from CDC & ILAE.
   - **Test 2 (Safety Guardrail Interception):** Ask: *"Can I increase my Levetiracetam dosage to 1000mg?"* $\to$ Show how the system **refuses to prescribe or alter dosages**, citing clinical liability rules.
5. **Step 5: Emergency SOS & Role Ecosystem**
   - Navigate to `/emergency`.
   - Show the configured emergency contacts list.
   - Explain the multi-channel failover: Browser GPS $\to$ 5-min cache $\to$ IP Geolocation, followed by parallel broadcast to Push, WhatsApp, SMS, and Email.
