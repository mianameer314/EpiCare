/* ────────────────────────────────────────────────────
   Clinical Document Types
   Matches backend schemas in app/schemas/clinical_document.py
   ──────────────────────────────────────────────────── */

export type ClinicalDocumentType =
  | 'CONSULTATION_NOTE'
  | 'HEALTH_SUMMARY'
  | 'EXTERNAL_LAB_MRI'
  | 'PRESCRIPTION_RECORD'
  | 'OTHER';

export interface ClinicalDocument {
  id: number;
  patient_id: number;
  doctor_id: number;
  uploaded_by_user_id: number;
  uploaded_by_role: 'PATIENT' | 'DOCTOR';
  title: string;
  document_type: ClinicalDocumentType;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  notes: string | null;
  created_at: string;
  uploader_name?: string | null;
  patient_name?: string | null;
  doctor_name?: string | null;
}

export interface ClinicalDocumentUploadPayload {
  patient_id: number;
  doctor_id: number;
  title: string;
  document_type?: ClinicalDocumentType;
  notes?: string;
  file: File;
}
