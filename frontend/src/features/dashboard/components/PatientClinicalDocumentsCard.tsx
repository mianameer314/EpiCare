import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  UploadCloud,
  Download,
  Share2,
  Stethoscope,
  Clock,
  PlusCircle,
  X,
  FileCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { clinicalDocumentsApi } from '../../../api/clinicalDocuments';
import { connectionsApi } from '../../../api/connections';
import { dashboardApi } from '../../../api/dashboard';
import type { ClinicalDocument, ClinicalDocumentType } from '../../../types/clinicalDocument';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../providers/ToastProvider';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import '../../doctor/components/ClinicalDocumentsHub.css';

function formatDoctorName(name?: string | null): string {
  if (!name) return 'Specialist';
  const trimmed = name.trim();
  const stripped = trimmed.replace(/^(dr\.?\s*)+/i, '');
  return `Dr. ${stripped}`;
}

export function PatientClinicalDocumentsCard() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'ALL' | 'DOCTOR' | 'MY_DOCS'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [isExportingAndSharing, setIsExportingAndSharing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  // Upload Form State
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<ClinicalDocumentType>('EXTERNAL_LAB_MRI');
  const [formNotes, setFormNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');

  // Fetch Connected Doctors
  const { data: myDoctors = [] } = useQuery({
    queryKey: ['patient', 'my-doctors'],
    queryFn: () => connectionsApi.getPatientDoctors(),
  });

  const activeDoctors = myDoctors.filter((d) => d.relationship_status === 'ACTIVE');
  const primaryDoctor = activeDoctors[0] || myDoctors[0];
  const connectedDoctorId = Number(selectedDoctorId || primaryDoctor?.doctor?.id);

  // Fetch Documents
  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['clinical-documents', user?.id],
    queryFn: () => clinicalDocumentsApi.listPatientDocuments(user?.id!),
    enabled: !!user?.id,
  });

  // Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: (payload: { patient_id: number; doctor_id: number; title: string; document_type: ClinicalDocumentType; notes?: string; file: File }) =>
      clinicalDocumentsApi.uploadDocument(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clinical-documents', user?.id] });
      toast.success('Document shared with your doctor successfully!');
      closeModal();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.message || 'Failed to upload document.';
      setUploadError(msg);
      toast.error(msg);
    },
  });

  const closeModal = () => {
    setModalOpen(false);
    setFormTitle('');
    setFormNotes('');
    setSelectedFile(null);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setUploadError('Only PDF, JPG, PNG, or WebP files are allowed.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('File size cannot exceed 15MB.');
      return;
    }

    setUploadError('');
    setSelectedFile(file);
    if (!formTitle) {
      const clean = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setFormTitle(clean);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectedDoctorId) {
      setUploadError('You must be connected to a verified doctor before sharing records.');
      return;
    }
    if (!formTitle.trim()) {
      setUploadError('Please enter a document title.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Please select a file.');
      return;
    }

    uploadMutation.mutate({
      patient_id: user?.id!,
      doctor_id: connectedDoctorId,
      title: formTitle.trim(),
      document_type: formType,
      notes: formNotes.trim() || undefined,
      file: selectedFile,
    });
  };

  // 1-Click Share Health Report with Doctor
  const handleShareHealthReport = async () => {
    if (!connectedDoctorId) {
      toast.error('Connect with a verified doctor first to share your health report.');
      return;
    }

    setIsExportingAndSharing(true);
    try {
      // 1. Export PDF blob from server
      const blob = await dashboardApi.exportPdf();
      const dateStr = new Date().toISOString().slice(0, 10);
      const reportFile = new File([blob], `EpiCare_Health_Summary_${dateStr}.pdf`, {
        type: 'application/pdf',
      });

      // 2. Post to clinical documents hub
      await clinicalDocumentsApi.uploadDocument({
        patient_id: user?.id!,
        doctor_id: connectedDoctorId,
        title: `30-Day Clinical Health & Seizure Summary (${dateStr})`,
        document_type: 'HEALTH_SUMMARY',
        notes: 'Automatically compiled from active EpiCare telemetry and seizure logs.',
        file: reportFile,
      });

      queryClient.invalidateQueries({ queryKey: ['clinical-documents', user?.id] });
      toast.success(`Health report shared with Dr. ${primaryDoctor?.doctor?.full_name || 'Doctor'}!`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to share health report.');
    } finally {
      setIsExportingAndSharing(false);
    }
  };

  const handleDownload = async (doc: ClinicalDocument) => {
    setDownloadingId(doc.id);
    try {
      const blob = await clinicalDocumentsApi.downloadDocumentBlob(doc.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.file_name || `${doc.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error('Failed to download document attachment.');
    } finally {
      setDownloadingId(null);
    }
  };

  // Filter
  const filteredDocuments = documents.filter((doc) => {
    if (activeTab === 'ALL') return true;
    if (activeTab === 'DOCTOR') return doc.uploaded_by_role === 'DOCTOR';
    if (activeTab === 'MY_DOCS') return doc.uploaded_by_role === 'PATIENT';
    return true;
  });

  const getBadgeClass = (type: ClinicalDocumentType) => {
    switch (type) {
      case 'CONSULTATION_NOTE':
        return 'consultation';
      case 'HEALTH_SUMMARY':
        return 'summary';
      case 'EXTERNAL_LAB_MRI':
        return 'lab';
      case 'PRESCRIPTION_RECORD':
        return 'prescription';
      default:
        return 'other';
    }
  };

  const getTypeLabel = (type: ClinicalDocumentType) => {
    switch (type) {
      case 'CONSULTATION_NOTE':
        return 'Consultation Note';
      case 'HEALTH_SUMMARY':
        return 'Health Summary';
      case 'EXTERNAL_LAB_MRI':
        return 'Lab / MRI Scan';
      case 'PRESCRIPTION_RECORD':
        return 'Prescription Record';
      default:
        return 'Clinical Document';
    }
  };

  return (
    <div className="clinical-docs-hub" style={{ marginTop: 'var(--space-8)' }}>
      {/* Header */}
      <div className="clinical-docs-header">
        <div className="clinical-docs-title-group">
          <div className="clinical-docs-icon">
            <FileText size={22} />
          </div>
          <div>
            <h3 className="clinical-docs-title">Doctor Reports & Medical Records</h3>
            <p className="clinical-docs-subtitle">
              Mutual document sharing with {primaryDoctor?.doctor?.full_name ? `Dr. ${primaryDoctor.doctor.full_name}` : 'your connected care team'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Tabs */}
          <div className="clinical-docs-tabs">
            <button
              className={`clinical-docs-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              All ({documents.length})
            </button>
            <button
              className={`clinical-docs-tab-btn ${activeTab === 'DOCTOR' ? 'active' : ''}`}
              onClick={() => setActiveTab('DOCTOR')}
            >
              From Doctor
            </button>
            <button
              className={`clinical-docs-tab-btn ${activeTab === 'MY_DOCS' ? 'active' : ''}`}
              onClick={() => setActiveTab('MY_DOCS')}
            >
              Shared by Me
            </button>
          </div>

          {/* Action Buttons */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleShareHealthReport}
            disabled={isExportingAndSharing || !connectedDoctorId}
            title={!connectedDoctorId ? 'Connect with a doctor first' : 'Share 30-day health summary PDF'}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            {isExportingAndSharing ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
            <span>Share Health Summary PDF</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setModalOpen(true)}
            disabled={!connectedDoctorId}
            title={!connectedDoctorId ? 'Connect with a doctor first' : 'Upload lab or scan document'}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <PlusCircle size={15} />
            <span>Upload Document</span>
          </Button>
        </div>
      </div>

      {/* Document List */}
      {isLoading ? (
        <div style={{ padding: '24px', textAlign: 'center', color: '#6b7c72', fontSize: '0.9rem' }}>
          Loading your medical records and clinical notes...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div style={{ padding: '32px 20px', textAlign: 'center', background: '#ffffff', borderRadius: '16px', border: '1px dashed rgba(45, 90, 63, 0.2)' }}>
          <FileCheck size={36} style={{ color: '#88988e', margin: '0 auto 10px auto' }} />
          <p style={{ margin: 0, fontWeight: 600, color: '#1e3d2b' }}>No clinical documents available</p>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#6b7c72' }}>
            When your doctor uploads consultation notes or when you share health reports, they will appear here.
          </p>
        </div>
      ) : (
        <div className="clinical-docs-list">
          {filteredDocuments.map((doc) => (
            <div key={doc.id} className="clinical-doc-card">
              <div className="clinical-doc-info">
                <div className="clinical-doc-type-icon">
                  <FileText size={22} />
                </div>
                <div className="clinical-doc-details">
                  <h4 className="clinical-doc-name" title={doc.title}>
                    {doc.title}
                  </h4>
                  <div className="clinical-doc-meta">
                    <span className={`clinical-doc-badge ${getBadgeClass(doc.document_type)}`}>
                      {getTypeLabel(doc.document_type)}
                    </span>
                    <span>
                      {doc.uploaded_by_role === 'DOCTOR' ? (
                        <strong style={{ color: '#166534', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Stethoscope size={12} /> {doc.uploader_name ? `Dr. ${doc.uploader_name}` : 'Doctor'}
                        </strong>
                      ) : (
                        <strong style={{ color: '#1e40af' }}>Shared by You</strong>
                      )}
                    </span>
                    <span>•</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      <Clock size={12} /> {new Date(doc.created_at).toLocaleDateString()} at{' '}
                      {new Date(doc.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>•</span>
                    <span>{(doc.file_size_bytes / 1024 / 1024).toFixed(2)} MB</span>
                  </div>
                  {doc.notes && (
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#4a5b51', fontStyle: 'italic' }}>
                      "{doc.notes}"
                    </p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="clinical-doc-actions">
                <button
                  className="clinical-doc-btn primary"
                  onClick={() => handleDownload(doc)}
                  disabled={downloadingId === doc.id}
                  title="Download document"
                >
                  <Download size={14} />
                  <span>{downloadingId === doc.id ? 'Fetching...' : 'Download PDF'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="clinical-doc-modal-overlay">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="clinical-doc-modal-card"
            >
              <div className="clinical-doc-modal-header">
                <h3>Share Clinical Document</h3>
                <button className="clinical-doc-close-btn" onClick={closeModal}>
                  <X size={18} />
                </button>
              </div>

              {uploadError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 14px', borderRadius: '10px', fontSize: '0.82rem', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircle size={15} />
                  <span>{uploadError}</span>
                </div>
              )}

              <form onSubmit={handleUploadSubmit}>
                {/* Doctor Recipient Selection */}
                <div style={{ marginBottom: '14px' }}>
                  {activeDoctors.length > 1 ? (
                    <Select
                      id="patient_dash_doctor_selector"
                      name="doctor_id"
                      label="Select Recipient Doctor"
                      value={selectedDoctorId || String(primaryDoctor?.doctor?.id || activeDoctors[0]?.doctor?.id || '')}
                      onChange={(val) => setSelectedDoctorId(val)}
                      options={activeDoctors.map((doc) => ({
                        value: String(doc.doctor.id),
                        label: `${formatDoctorName(doc.doctor.full_name)} (${doc.specialty || 'Neurologist'})`,
                      }))}
                    />
                  ) : activeDoctors.length === 1 ? (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: 'rgba(56, 161, 105, 0.08)',
                        border: '1px solid rgba(56, 161, 105, 0.25)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Recipient Physician
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                          <Stethoscope size={14} style={{ color: 'var(--color-primary)' }} />
                          <span>{formatDoctorName(activeDoctors[0].doctor.full_name)}</span>
                          <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--color-text-muted)' }}>
                            • {activeDoctors[0].specialty || 'Neurologist'}
                          </span>
                        </div>
                      </div>
                      <span className="glass-badge" style={{ fontSize: '10px', color: 'var(--color-success)' }}>
                        Connected
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <AlertCircle size={15} />
                      <span>You are not currently connected with a doctor. Connect via Care Network to share files.</span>
                    </div>
                  )}
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <Input
                    id="patient_doc_title"
                    name="title"
                    label="Document Title"
                    placeholder="e.g. Previous Hospital MRI Scan & Bloodwork"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    required
                  />
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <Select
                    id="patient_doc_type"
                    name="document_type"
                    label="Document Type"
                    value={formType}
                    onChange={(val) => setFormType(val as ClinicalDocumentType)}
                    options={[
                      { value: 'EXTERNAL_LAB_MRI', label: 'External Diagnostic / Lab / MRI Scan' },
                      { value: 'HEALTH_SUMMARY', label: 'Previous Medical History & Health Summary' },
                      { value: 'PRESCRIPTION_RECORD', label: 'Prior Prescription Record' },
                      { value: 'OTHER', label: 'Other Document' },
                    ]}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#3d5a49', display: 'block', marginBottom: '4px' }}>
                    Document File (PDF, JPG, PNG up to 15MB)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                    id="patient_clinical_doc_file"
                  />

                  {!selectedFile ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        border: '1.5px dashed rgba(45, 90, 63, 0.35)',
                        borderRadius: '14px',
                        padding: '20px 16px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        background: 'rgba(255, 255, 255, 0.7)',
                      }}
                    >
                      <UploadCloud size={28} style={{ color: '#2d5a3f', margin: '0 auto 6px auto' }} />
                      <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 600, color: '#1e3d2b' }}>
                        Click to Browse PDF or Image
                      </p>
                      <p style={{ margin: '2px 0 0 0', fontSize: '0.72rem', color: '#6b7c72' }}>
                        PDF, JPG, PNG, or WebP up to 15MB
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '12px', background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                        <FileText size={20} style={{ color: '#166534', flexShrink: 0 }} />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#166534', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '300px' }}>
                          {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', padding: 0 }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#3d5a49', display: 'block', marginBottom: '4px' }}>
                    Notes for Doctor (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Provide any relevant context for your physician..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: 'none',
                      outline: 'none',
                      background: '#edf1ee',
                      fontSize: '13px',
                      color: '#24382c',
                      boxShadow: 'inset 2px 2px 5px rgba(175, 188, 180, 0.45), inset -2px -2px 5px #ffffff',
                      resize: 'none',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <Button type="button" variant="outline" onClick={closeModal} disabled={uploadMutation.isPending}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={uploadMutation.isPending}>
                    Share with Doctor
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
