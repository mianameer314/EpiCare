import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  UploadCloud,
  Download,
  Trash2,
  X,
  Clock,
  User,
  Stethoscope,
  AlertCircle,
  FileCheck,
  Eye,
  ExternalLink,
  Loader2,
  Search,
  FilePlus2,
  ShieldCheck,
} from 'lucide-react';
import { clinicalDocumentsApi } from '../../../api/clinicalDocuments';
import type { ClinicalDocument, ClinicalDocumentType } from '../../../types/clinicalDocument';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../providers/ToastProvider';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import './ClinicalDocumentsHub.css';

interface ClinicalDocumentsHubProps {
  patientId: number;
  patientName: string;
  isDoctorView?: boolean;
  doctorId?: number;
}

function formatDoctorName(name?: string | null): string {
  if (!name) return 'Specialist Physician';
  const trimmed = name.trim();
  return /^dr\.?\s+/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

function getDisplayTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*\(\d{4}[-/]\d{2}[-/]\d{2}\)\s*$/i, '')
    .replace(/\s*\(\d{2}[-/]\d{2}[-/]\d{4}\)\s*$/i, '')
    .trim();
}

export function ClinicalDocumentsHub({
  patientId,
  patientName,
  isDoctorView = true,
  doctorId,
}: ClinicalDocumentsHubProps) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'ALL' | 'SENT' | 'RECEIVED' | 'LABS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [viewingDoc, setViewingDoc] = useState<{ id: number; title: string; url: string; isPdf: boolean } | null>(null);
  const [loadingViewId, setLoadingViewId] = useState<number | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<ClinicalDocumentType>('CONSULTATION_NOTE');
  const [formNotes, setFormNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState('');

  // Fetch Documents
  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['clinical-documents', patientId, doctorId],
    queryFn: () => clinicalDocumentsApi.listPatientDocuments(patientId, doctorId),
    enabled: !!patientId,
  });

  // Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: (payload: { patient_id: number; doctor_id: number; title: string; document_type: ClinicalDocumentType; notes?: string; file: File }) =>
      clinicalDocumentsApi.uploadDocument(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clinical-documents', patientId] });
      toast.success('Document uploaded and shared successfully!');
      closeModal();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.message || 'Failed to upload document.';
      setUploadError(msg);
      toast.error(msg);
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (docId: number) => clinicalDocumentsApi.deleteDocument(docId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clinical-documents', patientId] });
      toast.success('Document removed.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to delete document.');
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
      // Auto-populate title from clean filename
      const clean = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setFormTitle(clean);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setUploadError('Please enter a document title.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Please select a file to upload.');
      return;
    }

    const docTargetDoctorId = isDoctorView ? user?.id! : doctorId!;
    if (!docTargetDoctorId) {
      setUploadError('Doctor ID missing for connection.');
      return;
    }

    uploadMutation.mutate({
      patient_id: patientId,
      doctor_id: docTargetDoctorId,
      title: formTitle.trim(),
      document_type: formType,
      notes: formNotes.trim() || undefined,
      file: selectedFile,
    });
  };

  const blobCacheRef = useRef<Record<number, string>>({});

  const handleViewDoc = async (doc: ClinicalDocument) => {
    const isPdf =
      doc.file_name?.toLowerCase().endsWith('.pdf') ||
      doc.document_type === 'HEALTH_SUMMARY' ||
      doc.document_type === 'CONSULTATION_NOTE';

    if (blobCacheRef.current[doc.id]) {
      setViewingDoc({ id: doc.id, title: doc.title, url: blobCacheRef.current[doc.id], isPdf });
      return;
    }

    setLoadingViewId(doc.id);
    try {
      const blob = await clinicalDocumentsApi.downloadDocumentBlob(doc.id, true);
      const url = window.URL.createObjectURL(blob);
      blobCacheRef.current[doc.id] = url;
      setViewingDoc({ id: doc.id, title: doc.title, url, isPdf });
    } catch (err: any) {
      toast.error('Failed to open document preview.');
    } finally {
      setLoadingViewId(null);
    }
  };

  const closeViewerModal = () => {
    setViewingDoc(null);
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

  // Filter logic
  const filteredDocuments = documents.filter((doc) => {
    // Search matching
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = doc.title.toLowerCase().includes(q);
      const matchUploader = (doc.uploader_name || '').toLowerCase().includes(q);
      const matchNotes = (doc.notes || '').toLowerCase().includes(q);
      if (!matchTitle && !matchUploader && !matchNotes) return false;
    }

    // Tab matching
    if (activeTab === 'ALL') return true;
    if (activeTab === 'SENT') return doc.uploaded_by_role === 'DOCTOR';
    if (activeTab === 'RECEIVED') return doc.uploaded_by_role === 'PATIENT';
    if (activeTab === 'LABS') return doc.document_type === 'EXTERNAL_LAB_MRI';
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
        return 'Doctor Consultation Note';
      case 'HEALTH_SUMMARY':
        return 'Health & Seizure Summary';
      case 'EXTERNAL_LAB_MRI':
        return 'Lab / MRI Scan';
      case 'PRESCRIPTION_RECORD':
        return 'Prescription Record';
      default:
        return 'Clinical Document';
    }
  };

  return (
    <div className="clinical-docs-hub">
      {/* ── Professional Header ── */}
      <div className="clinical-docs-header">
        <div className="clinical-docs-title-group">
          <div className="clinical-docs-icon">
            <FileText size={22} />
          </div>
          <div>
            <div className="clinical-docs-pretitle">
              <ShieldCheck size={13} />
              <span>PATIENT CLINICAL DOSSIER &amp; VAULT</span>
            </div>
            <h3 className="clinical-docs-title">Medical Records &amp; Clinical Reports</h3>
            <p className="clinical-docs-subtitle">
              Encrypted bidirectional exchange of neurology consultation notes, seizure summaries, and MRI/lab scans with <strong>{patientName}</strong>.
            </p>
          </div>
        </div>

        <button
          className="clinical-doc-btn primary"
          onClick={() => setModalOpen(true)}
          style={{ padding: '9px 16px', fontSize: '0.84rem' }}
        >
          <FilePlus2 size={16} />
          <span>Upload Clinical Document</span>
        </button>
      </div>

      {/* ── Filter Tabs & Search Controls ── */}
      <div className="clinical-docs-controls-row">
        <div className="clinical-docs-tabs">
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            All Records ({documents.length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'SENT' ? 'active' : ''}`}
            onClick={() => setActiveTab('SENT')}
          >
            Doctor Notes ({documents.filter((d) => d.uploaded_by_role === 'DOCTOR').length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'RECEIVED' ? 'active' : ''}`}
            onClick={() => setActiveTab('RECEIVED')}
          >
            From Patient ({documents.filter((d) => d.uploaded_by_role === 'PATIENT').length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'LABS' ? 'active' : ''}`}
            onClick={() => setActiveTab('LABS')}
          >
            Labs &amp; Scans ({documents.filter((d) => d.document_type === 'EXTERNAL_LAB_MRI').length})
          </button>
        </div>

        <div className="clinical-docs-search-wrapper">
          <Search size={15} className="clinical-docs-search-icon" />
          <input
            type="text"
            className="clinical-docs-search-input"
            placeholder="Search records by title, remarks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* ── Document List ── */}
      {isLoading ? (
        <div style={{ padding: '36px', textAlign: 'center', color: '#6b7c72', fontSize: '0.92rem' }}>
          <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px auto', color: '#2d5a3f' }} />
          Loading patient clinical records...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div style={{ padding: '40px 20px', textAlign: 'center', background: '#ffffff', borderRadius: '18px', border: '1.5px dashed rgba(45, 90, 63, 0.2)' }}>
          <FileCheck size={40} style={{ color: '#88988e', margin: '0 auto 12px auto' }} />
          <h4 style={{ margin: 0, fontWeight: 700, color: '#1e3d2b', fontSize: '1.05rem' }}>No clinical documents found</h4>
          <p style={{ margin: '6px 0 0 0', fontSize: '0.84rem', color: '#6b7c72', maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
            {searchQuery
              ? `No records match "${searchQuery}". Try adjusting or clearing your search.`
              : `Upload a consultation report or seizure management plan to begin ${patientName}'s clinical archive.`}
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
                  <h4 className="clinical-doc-name" title={getDisplayTitle(doc.title)}>
                    {getDisplayTitle(doc.title)}
                  </h4>
                  <div className="clinical-doc-meta">
                    <span className={`clinical-doc-badge ${getBadgeClass(doc.document_type)}`}>
                      {getTypeLabel(doc.document_type)}
                    </span>
                    <span>
                      {doc.uploaded_by_role === 'DOCTOR' ? (
                        <strong style={{ color: '#166534', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Stethoscope size={12} /> {formatDoctorName(doc.uploader_name)}
                        </strong>
                      ) : (
                        <strong style={{ color: '#1e40af', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <User size={12} /> {doc.uploader_name || patientName}
                        </strong>
                      )}
                    </span>
                    <span>•</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      <Clock size={12} /> {new Date(doc.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })} at{' '}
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

              {/* Actions: View PDF + Download + Delete */}
              <div className="clinical-doc-actions">
                <button
                  className="clinical-doc-btn secondary"
                  onClick={() => handleViewDoc(doc)}
                  disabled={loadingViewId === doc.id}
                  title="View PDF preview"
                >
                  {loadingViewId === doc.id ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                  <span>{loadingViewId === doc.id ? 'Loading...' : 'View PDF'}</span>
                </button>

                <button
                  className="clinical-doc-btn primary"
                  onClick={() => handleDownload(doc)}
                  disabled={downloadingId === doc.id}
                  title="Download attachment"
                >
                  <Download size={14} />
                  <span>{downloadingId === doc.id ? 'Fetching...' : 'Download'}</span>
                </button>

                {doc.uploaded_by_user_id === user?.id && (
                  <button
                    className="clinical-doc-btn delete"
                    onClick={() => {
                      if (confirm('Are you sure you want to delete this shared document?')) {
                        deleteMutation.mutate(doc.id);
                      }
                    }}
                    title="Delete document"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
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

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '12px' }}>
                  <Input
                    id="doc_title"
                    name="title"
                    label="Document Title"
                    placeholder="e.g. Clinical Neurological Consultation Summary"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    required
                  />
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <Select
                    id="doc_type"
                    name="document_type"
                    label="Category / Document Type"
                    value={formType}
                    onChange={(val) => setFormType(val as ClinicalDocumentType)}
                    options={[
                      { value: 'CONSULTATION_NOTE', label: 'Consultation Note / Clinical Report' },
                      { value: 'HEALTH_SUMMARY', label: 'Health & Seizure Summary Report' },
                      { value: 'EXTERNAL_LAB_MRI', label: 'External Diagnostic / MRI Lab Scan' },
                      { value: 'PRESCRIPTION_RECORD', label: 'Prescription & Dosage Record' },
                      { value: 'OTHER', label: 'Other Clinical Document' },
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
                    id="clinical_doc_file"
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
                    Clinical Remarks / Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Add any specific clinical remarks, instructions, or findings..."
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
                    Upload & Share
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Document Lightbox Preview Modal ── */}
      <AnimatePresence>
        {viewingDoc && (
          <div className="clinical-doc-modal-overlay" onClick={closeViewerModal}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="doc-preview-modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="doc-preview-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                  <FileText size={20} style={{ color: '#2d5a3f', flexShrink: 0 }} />
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#1e3d2b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {viewingDoc.title}
                  </h3>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <a
                    href={viewingDoc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="clinical-doc-btn secondary"
                    style={{ textDecoration: 'none', padding: '6px 12px', fontSize: '0.78rem' }}
                    title="Open in new browser tab"
                  >
                    <ExternalLink size={13} />
                    <span>Open in New Tab</span>
                  </a>

                  <button
                    className="clinical-doc-close-btn"
                    onClick={closeViewerModal}
                    title="Close preview"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="doc-preview-modal-body">
                {viewingDoc.isPdf ? (
                  <iframe
                    src={viewingDoc.url}
                    title={viewingDoc.title}
                    className="doc-preview-iframe"
                  />
                ) : (
                  <img
                    src={viewingDoc.url}
                    alt={viewingDoc.title}
                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                  />
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
