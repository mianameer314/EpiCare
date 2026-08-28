import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Download,
  Share2,
  UploadCloud,
  Stethoscope,
  Clock,
  X,
  FileCheck,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Search,
  CheckCircle2,
  FilePlus2,
  Lock,
  Eye,
  ExternalLink,
  UserCheck,
  ChevronDown,
} from 'lucide-react';
import { clinicalDocumentsApi } from '../../api/clinicalDocuments';
import { connectionsApi } from '../../api/connections';
import { dashboardApi } from '../../api/dashboard';
import type { ClinicalDocument, ClinicalDocumentType } from '../../types/clinicalDocument';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../providers/ToastProvider';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import '../doctor/components/ClinicalDocumentsHub.css';
import './MedicalRecordsPage.css';

function formatDoctorName(name?: string | null): string {
  if (!name) return 'Care Specialist';
  const trimmed = name.trim();
  return /^dr\.?\s+/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

function getDisplayTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*\(\d{4}[-/]\d{2}[-/]\d{2}\)\s*$/i, '')
    .replace(/\s*\(\d{2}[-/]\d{2}[-/]\d{4}\)\s*$/i, '')
    .trim();
}

export function MedicalRecordsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const doctorFilterRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'ALL' | 'DOCTOR' | 'MY_DOCS' | 'LABS'>('ALL');
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>('ALL');
  const [doctorFilterOpen, setDoctorFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [shareSummaryModalOpen, setShareSummaryModalOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSharingPdf, setIsSharingPdf] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [viewingDoc, setViewingDoc] = useState<{ id: number; title: string; url: string; isPdf: boolean } | null>(null);
  const [loadingViewId, setLoadingViewId] = useState<number | null>(null);

  // Close doctor filter dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (doctorFilterRef.current && !doctorFilterRef.current.contains(e.target as Node)) {
        setDoctorFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Upload Form State
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<ClinicalDocumentType>('EXTERNAL_LAB_MRI');
  const [formNotes, setFormNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState('');

  // Share Health Summary Form State
  const [selectedDoctorIdForSummary, setSelectedDoctorIdForSummary] = useState<string>('');
  const [selectedDoctorIdForUpload, setSelectedDoctorIdForUpload] = useState<string>('');
  const [summaryCustomNotes, setSummaryCustomNotes] = useState('');
  const [shareSummaryError, setShareSummaryError] = useState('');

  // Fetch Connected Doctors
  const { data: myDoctors = [] } = useQuery({
    queryKey: ['patient', 'my-doctors'],
    queryFn: () => connectionsApi.getPatientDoctors(),
  });

  const activeDoctors = myDoctors.filter((d) => d.relationship_status === 'ACTIVE');
  const primaryDoctor = activeDoctors[0] || myDoctors[0];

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
      closeUploadModal();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail || err.message || 'Failed to upload document.';
      setUploadError(msg);
      toast.error(msg);
    },
  });

  // 1. Export Clinical PDF (Local Download)
  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      toast.info('Compiling official neurological health summary dossier...');
      const blob = await dashboardApi.exportPdf();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `EpiCare_Clinical_Report_${dateStr}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Clinical PDF dossier downloaded successfully!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate clinical PDF report.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // 2. Share Health Summary with Selected Doctor
  const handleConfirmShareSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    const docIdNum = Number(selectedDoctorIdForSummary || primaryDoctor?.doctor?.id);
    if (!docIdNum) {
      setShareSummaryError('Please select a doctor to share your health summary with.');
      return;
    }

    setIsSharingPdf(true);
    setShareSummaryError('');
    try {
      const blob = await dashboardApi.exportPdf();
      const dateStr = new Date().toISOString().slice(0, 10);
      const reportFile = new File([blob], `EpiCare_Health_Summary_${dateStr}.pdf`, {
        type: 'application/pdf',
      });

      const recipientDoc = activeDoctors.find((d) => d.doctor.id === docIdNum);
      const docName = formatDoctorName(recipientDoc?.doctor?.full_name);

      await clinicalDocumentsApi.uploadDocument({
        patient_id: user?.id!,
        doctor_id: docIdNum,
        title: '30-Day Clinical Health & Seizure Summary',
        document_type: 'HEALTH_SUMMARY',
        notes: summaryCustomNotes.trim() || 'Automatically compiled from active EpiCare telemetry and seizure logs.',
        file: reportFile,
      });

      queryClient.invalidateQueries({ queryKey: ['clinical-documents', user?.id] });
      toast.success(`30-day health summary report shared with ${docName}!`);
      closeShareSummaryModal();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to share health report.';
      setShareSummaryError(msg);
      toast.error(msg);
    } finally {
      setIsSharingPdf(false);
    }
  };

  const blobCacheRef = useRef<Record<number, string>>({});

  // 3. View Document Blob in Lightbox Modal (Ultra-Fast with In-Memory Blob Cache)
  const handleViewDoc = async (doc: ClinicalDocument) => {
    const isPdf =
      doc.file_name?.toLowerCase().endsWith('.pdf') ||
      doc.document_type === 'HEALTH_SUMMARY' ||
      doc.document_type === 'CONSULTATION_NOTE';

    // Instant zero-latency open if already cached in session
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
      toast.error(err?.message || 'Failed to open document preview.');
    } finally {
      setLoadingViewId(null);
    }
  };

  const closeViewerModal = () => {
    setViewingDoc(null);
  };

  // 4. Download Document Blob
  const handleDownloadDoc = async (doc: ClinicalDocument) => {
    setDownloadingId(doc.id);
    try {
      const blob = await clinicalDocumentsApi.downloadDocumentBlob(doc.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const rawName = doc.file_name || `${doc.title}.pdf`;
      const safeFilename = rawName.replace(/[/\\?%*:|"<>]/g, '-');
      link.setAttribute('download', safeFilename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download document attachment.');
    } finally {
      setDownloadingId(null);
    }
  };

  const closeUploadModal = () => {
    setModalOpen(false);
    setFormTitle('');
    setFormNotes('');
    setSelectedFile(null);
    setUploadError('');
    setSelectedDoctorIdForUpload('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const closeShareSummaryModal = () => {
    setShareSummaryModalOpen(false);
    setSummaryCustomNotes('');
    setShareSummaryError('');
    setSelectedDoctorIdForSummary('');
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
    const docIdNum = Number(selectedDoctorIdForUpload || primaryDoctor?.doctor?.id);
    if (!docIdNum) {
      setUploadError('You must be connected to a verified doctor before sharing records.');
      return;
    }
    if (!formTitle.trim()) {
      setUploadError('Please enter a document title.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Please select a file to upload.');
      return;
    }

    uploadMutation.mutate({
      patient_id: user?.id!,
      doctor_id: docIdNum,
      title: formTitle.trim(),
      document_type: formType,
      notes: formNotes.trim() || undefined,
      file: selectedFile,
    });
  };

  // Filter & Search
  const filteredDocuments = documents.filter((doc) => {
    // Doctor Filter match
    if (selectedDoctorFilter !== 'ALL') {
      if (doc.doctor_id !== Number(selectedDoctorFilter)) return false;
    }

    // Search match
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = doc.title.toLowerCase().includes(q);
      const matchUploader = (doc.uploader_name || '').toLowerCase().includes(q);
      const matchNotes = (doc.notes || '').toLowerCase().includes(q);
      if (!matchTitle && !matchUploader && !matchNotes) return false;
    }

    // Tab match
    if (activeTab === 'ALL') return true;
    if (activeTab === 'DOCTOR') return doc.uploaded_by_role === 'DOCTOR';
    if (activeTab === 'MY_DOCS') return doc.uploaded_by_role === 'PATIENT';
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
        return 'Clinical Record';
    }
  };

  return (
    <div className="medical-records-page">
      {/* ── Top Hero Shell ── */}
      <motion.div
        className="records-hero-shell"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="records-hero-content">
          <div className="records-pre-title">
            <span className="live-status-dot" />
            <span>CLINICAL RECORDS &amp; TELEMETRY DOSSIER</span>
          </div>
          <h1 className="records-hero-title">Medical Records &amp; Reports</h1>
          <p className="records-hero-sub">
            Secure repository for your clinical consultations, comprehensive seizure summaries, and mutual medical records.
          </p>
        </div>

        {/* ── Top Action Buttons ── */}
        <div className="records-hero-actions">
          {/* Export PDF Button (Local Download) */}
          <button
            className="records-action-btn primary"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            aria-label="Download Official Neurological Clinical Report PDF"
          >
            {isExportingPdf ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            <span>Export Clinical PDF</span>
          </button>

          {/* Share 30-Day Health Summary with Doctor (Opens Selection Modal) */}
          <button
            className="records-action-btn secondary"
            onClick={() => {
              setSelectedDoctorIdForSummary(String(primaryDoctor?.doctor?.id || ''));
              setShareSummaryModalOpen(true);
            }}
            disabled={activeDoctors.length === 0}
            title={activeDoctors.length === 0 ? 'Connect with a doctor in Care Network first' : 'Select doctor and share 30-day health summary'}
          >
            <Share2 size={16} />
            <span>Share 30-Day Health Summary</span>
          </button>

          {/* Upload Document Modal Button */}
          <button
            className="records-action-btn secondary"
            onClick={() => {
              setSelectedDoctorIdForUpload(String(primaryDoctor?.doctor?.id || ''));
              setModalOpen(true);
            }}
            disabled={activeDoctors.length === 0}
            title={activeDoctors.length === 0 ? 'Connect with a doctor in Care Network first' : 'Upload lab or scan document'}
          >
            <FilePlus2 size={16} />
            <span>Upload Document</span>
          </button>
        </div>
      </motion.div>

      {/* ── Care Team Connection Banner ── */}
      {primaryDoctor ? (
        <div className="records-care-team-card">
          <div className="records-care-team-info">
            <div className="records-doctor-avatar">
              <Stethoscope size={22} />
            </div>
            <div>
              <h3 className="records-doctor-name">
                {formatDoctorName(primaryDoctor.doctor?.full_name)}
              </h3>
              <p className="records-doctor-meta">
                {primaryDoctor.specialty || 'Neurologist'} · {primaryDoctor.hospital_affiliation || 'Verified Clinical Partner'}
              </p>
            </div>
          </div>

          <div className="records-security-tag">
            <ShieldCheck size={15} />
            <span>Encrypted Doctor-Patient Sharing Active ({activeDoctors.length} {activeDoctors.length === 1 ? 'Doctor' : 'Doctors'})</span>
          </div>
        </div>
      ) : (
        <div className="records-care-team-card" style={{ background: '#fffbeb', borderColor: '#fde68a' }}>
          <div className="records-care-team-info">
            <div className="records-doctor-avatar" style={{ background: '#d97706' }}>
              <Lock size={20} />
            </div>
            <div>
              <h3 className="records-doctor-name" style={{ color: '#92400e' }}>
                No Active Care Specialist Connected
              </h3>
              <p className="records-doctor-meta" style={{ color: '#b45309' }}>
                Link with your physician via the Care Network to enable instant 2-way clinical document exchange.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Filter Tabs, Doctor Selection & Search Controls ── */}
      <div className="records-controls-row">
        <div className="clinical-docs-tabs" style={{ margin: 0 }}>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            All Records ({documents.length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'DOCTOR' ? 'active' : ''}`}
            onClick={() => setActiveTab('DOCTOR')}
          >
            Doctor Reports ({documents.filter((d) => d.uploaded_by_role === 'DOCTOR').length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'MY_DOCS' ? 'active' : ''}`}
            onClick={() => setActiveTab('MY_DOCS')}
          >
            Shared by Me ({documents.filter((d) => d.uploaded_by_role === 'PATIENT').length})
          </button>
          <button
            className={`clinical-docs-tab-btn ${activeTab === 'LABS' ? 'active' : ''}`}
            onClick={() => setActiveTab('LABS')}
          >
            Labs &amp; Scans ({documents.filter((d) => d.document_type === 'EXTERNAL_LAB_MRI').length})
          </button>
        </div>

        <div className="records-filter-controls">
          {/* Custom EpiCare Doctor Filter Dropdown */}
          {activeDoctors.length > 0 && (
            <div className="records-doctor-filter-wrapper" ref={doctorFilterRef}>
              <button
                type="button"
                className={`records-doctor-filter-trigger ${doctorFilterOpen ? 'open' : ''}`}
                onClick={() => setDoctorFilterOpen(!doctorFilterOpen)}
                aria-haspopup="listbox"
                aria-expanded={doctorFilterOpen}
              >
                <div className="records-doctor-filter-trigger-content">
                  <UserCheck size={15} className="records-doctor-filter-icon" />
                  <span>
                    {selectedDoctorFilter === 'ALL'
                      ? `All Care Specialists (${activeDoctors.length})`
                      : (() => {
                          const matched = activeDoctors.find((d) => String(d.doctor.id) === selectedDoctorFilter);
                          return matched ? formatDoctorName(matched.doctor.full_name) : 'Selected Doctor';
                        })()}
                  </span>
                </div>
                <motion.div animate={{ rotate: doctorFilterOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                  <ChevronDown size={15} style={{ color: '#2d5a3f' }} />
                </motion.div>
              </button>

              <AnimatePresence>
                {doctorFilterOpen && (
                  <motion.div
                    className="records-doctor-dropdown-menu"
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                  >
                    <button
                      type="button"
                      className={`records-doctor-dropdown-item ${selectedDoctorFilter === 'ALL' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedDoctorFilter('ALL');
                        setDoctorFilterOpen(false);
                      }}
                    >
                      <span>All Care Specialists ({activeDoctors.length})</span>
                      {selectedDoctorFilter === 'ALL' && <CheckCircle2 size={14} />}
                    </button>

                    {activeDoctors.map((doc) => {
                      const isSelected = selectedDoctorFilter === String(doc.doctor.id);
                      return (
                        <button
                          key={doc.doctor.id}
                          type="button"
                          className={`records-doctor-dropdown-item ${isSelected ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedDoctorFilter(String(doc.doctor.id));
                            setDoctorFilterOpen(false);
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: isSelected ? 700 : 600 }}>
                              {formatDoctorName(doc.doctor.full_name)}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#6b7c72' }}>
                              {doc.specialty || 'Neurology'} · {doc.hospital_affiliation || 'Clinical Partner'}
                            </div>
                          </div>
                          {isSelected && <CheckCircle2 size={14} style={{ flexShrink: 0 }} />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div className="records-search-wrapper">
            <Search size={16} className="records-search-icon" />
            <input
              type="text"
              className="records-search-input"
              placeholder="Search records by title, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ── Document List ── */}
      {isLoading ? (
        <div style={{ padding: '36px', textAlign: 'center', color: '#6b7c72', fontSize: '0.92rem' }}>
          <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px auto', color: '#2d5a3f' }} />
          Loading your medical records and clinical reports...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div
          style={{
            padding: '48px 20px',
            textAlign: 'center',
            background: '#ffffff',
            borderRadius: '20px',
            border: '1.5px dashed rgba(45, 90, 63, 0.2)',
          }}
        >
          <FileCheck size={44} style={{ color: '#88988e', margin: '0 auto 12px auto' }} />
          <h3 style={{ margin: 0, fontWeight: 700, color: '#1e3d2b', fontSize: '1.1rem' }}>
            No medical records found
          </h3>
          <p style={{ margin: '6px 0 0 0', fontSize: '0.84rem', color: '#6b7c72', maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
            {searchQuery || selectedDoctorFilter !== 'ALL'
              ? 'No records match the current filters. Try changing or clearing your selections.'
              : 'Export your 30-day clinical report above or upload external MRI and lab results to build your medical history.'}
          </p>
        </div>
      ) : (
        <div className="clinical-docs-list" style={{ marginTop: 0 }}>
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
                          <CheckCircle2 size={12} /> Shared by You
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

              {/* Actions: View PDF & Download */}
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
                  onClick={() => handleDownloadDoc(doc)}
                  disabled={downloadingId === doc.id}
                  title="Download document file"
                >
                  <Download size={14} />
                  <span>{downloadingId === doc.id ? 'Fetching...' : 'Download'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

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

      {/* ── Share 30-Day Health Summary Modal ── */}
      <AnimatePresence>
        {shareSummaryModalOpen && (
          <div className="clinical-doc-modal-overlay">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="clinical-doc-modal-card"
              style={{ maxWidth: '560px' }}
            >
              <div className="clinical-doc-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem' }}>Share 30-Day Health Summary</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#556b5e' }}>
                    Send an updated clinical telemetry and seizure report directly to your care specialist.
                  </p>
                </div>
                <button className="clinical-doc-close-btn" onClick={closeShareSummaryModal}>
                  <X size={18} />
                </button>
              </div>

              {shareSummaryError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#dc2626',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    marginBottom: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{shareSummaryError}</span>
                </div>
              )}

              <form onSubmit={handleConfirmShareSummary}>
                {/* Included Data Checklist */}
                <div className="summary-inclusion-box">
                  <div className="summary-inclusion-title">Included in this 30-Day Report</div>
                  <div className="summary-inclusion-list">
                    <div className="summary-inclusion-item">
                      <CheckCircle2 size={15} />
                      <span>30-Day Seizure Logs &amp; Events</span>
                    </div>
                    <div className="summary-inclusion-item">
                      <CheckCircle2 size={15} />
                      <span>AED Medication Adherence %</span>
                    </div>
                    <div className="summary-inclusion-item">
                      <CheckCircle2 size={15} />
                      <span>Sleep Duration &amp; Patterns</span>
                    </div>
                    <div className="summary-inclusion-item">
                      <CheckCircle2 size={15} />
                      <span>Logged Lifestyle Triggers</span>
                    </div>
                  </div>
                </div>

                {/* Doctor Selection Dropdown */}
                <div style={{ marginBottom: '14px' }}>
                  <Select
                    id="summary_doctor_selector"
                    name="doctor_id"
                    label="Select Receiving Neurologist / Doctor"
                    value={selectedDoctorIdForSummary || String(primaryDoctor?.doctor?.id || '')}
                    onChange={(val) => setSelectedDoctorIdForSummary(val)}
                    options={activeDoctors.map((doc) => ({
                      value: String(doc.doctor.id),
                      label: `${formatDoctorName(doc.doctor.full_name)} — ${doc.specialty || 'Neurologist'} (${doc.hospital_affiliation || 'Verified Partner'})`,
                    }))}
                  />
                  {activeDoctors.length > 1 && (
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.72rem', color: '#6b7c72' }}>
                      You have {activeDoctors.length} connected physicians. Select the one who should receive this report.
                    </p>
                  )}
                </div>

                {/* Custom Notes */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#3d5a49', display: 'block', marginBottom: '4px' }}>
                    Clinical Note / Remarks for Doctor (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={summaryCustomNotes}
                    onChange={(e) => setSummaryCustomNotes(e.target.value)}
                    placeholder="e.g. Dr. Ameer, sharing my updated 30-day seizure logs and med adherence before our Friday appointment."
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
                  <Button type="button" variant="outline" onClick={closeShareSummaryModal} disabled={isSharingPdf}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={isSharingPdf}>
                    <span>{isSharingPdf ? 'Generating & Transmitting...' : 'Confirm & Share with Doctor'}</span>
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Upload External Document Modal ── */}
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
                <h3>Upload &amp; Share Medical Record</h3>
                <button className="clinical-doc-close-btn" onClick={closeUploadModal}>
                  <X size={18} />
                </button>
              </div>

              {uploadError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#dc2626',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    marginBottom: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{uploadError}</span>
                </div>
              )}

              <form onSubmit={handleUploadSubmit}>
                {/* Doctor Recipient Selection */}
                <div style={{ marginBottom: '14px' }}>
                  {activeDoctors.length > 1 ? (
                    <Select
                      id="upload_doctor_selector"
                      name="doctor_id"
                      label="Select Recipient Doctor"
                      value={selectedDoctorIdForUpload || String(primaryDoctor?.doctor?.id || activeDoctors[0]?.doctor?.id || '')}
                      onChange={(val) => setSelectedDoctorIdForUpload(val)}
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
                    id="patient_record_title"
                    name="title"
                    label="Record / Document Title"
                    placeholder="e.g. Brain MRI Scan with Contrast (1.5T)"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    required
                  />
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <Select
                    id="patient_record_type"
                    name="document_type"
                    label="Document Category"
                    value={formType}
                    onChange={(val) => setFormType(val as ClinicalDocumentType)}
                    options={[
                      { value: 'EXTERNAL_LAB_MRI', label: 'External Diagnostic / Lab / MRI Scan' },
                      { value: 'HEALTH_SUMMARY', label: 'Previous Medical History & Summary' },
                      { value: 'PRESCRIPTION_RECORD', label: 'Prior AED Prescription Record' },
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
                    id="patient_records_file_input"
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
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                        <FileText size={20} style={{ color: '#166534', flexShrink: 0 }} />
                        <span
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            color: '#166534',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '300px',
                          }}
                        >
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
                    placeholder="Provide any relevant context for your care team..."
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
                  <Button type="button" variant="outline" onClick={closeUploadModal} disabled={uploadMutation.isPending}>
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
