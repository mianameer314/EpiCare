import { apiClient } from './client';
import type { ClinicalDocument, ClinicalDocumentUploadPayload } from '../types/clinicalDocument';

/* ────────────────────────────────────────────────────
   Clinical Documents API Module
   Matches FastAPI endpoints in app/api/v1/clinical_documents.py
   ──────────────────────────────────────────────────── */

export const clinicalDocumentsApi = {
  listPatientDocuments: (patientId: number, doctorId?: number) => {
    const sp = new URLSearchParams();
    if (doctorId) sp.set('doctor_id', String(doctorId));
    const qs = sp.toString();
    return apiClient.get<ClinicalDocument[]>(`/clinical-documents/patient/${patientId}${qs ? `?${qs}` : ''}`);
  },

  uploadDocument: (payload: ClinicalDocumentUploadPayload) => {
    const formData = new FormData();
    formData.append('patient_id', String(payload.patient_id));
    formData.append('doctor_id', String(payload.doctor_id));
    formData.append('title', payload.title);
    if (payload.document_type) {
      formData.append('document_type', payload.document_type);
    }
    if (payload.notes) {
      formData.append('notes', payload.notes);
    }
    formData.append('file', payload.file);

    return apiClient.post<ClinicalDocument>('/clinical-documents/upload', formData);
  },

  downloadDocumentBlob: (documentId: number, inline: boolean = false) => {
    return apiClient.getBlob(`/clinical-documents/${documentId}/download${inline ? '?inline=true' : ''}`);
  },

  deleteDocument: (documentId: number) => {
    return apiClient.delete<void>(`/clinical-documents/${documentId}`);
  },
};
