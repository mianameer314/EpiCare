import React from 'react';
import {
  BrainCircuit,
  UploadCloud,
  Lock,
  Eye,
  Calendar,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import type { EegSession } from '../../../api/eeg';
import type { User } from '../../../types/auth';

interface PatientEEGDiagnosticsProps {
  sessions: EegSession[];
  patientName: string;
  currentUser: User | null;
  onOpenUploadModal: () => void;
  onSelectSession: (sessionId: number) => void;
  onToggleVisibility: (sessionId: number, currentShared: boolean) => void;
  isTogglingVisibility?: boolean;
  isLoading?: boolean;
  isVerified?: boolean;
}

export const PatientEEGDiagnostics: React.FC<PatientEEGDiagnosticsProps> = ({
  sessions,
  patientName,
  currentUser,
  onOpenUploadModal,
  onSelectSession,
  onToggleVisibility,
  isTogglingVisibility = false,
  isLoading = false,
  isVerified = true,
}) => {
  return (
    <section className="eeg-diagnostics-section" aria-label="Diagnostic EEG Sessions and AI Telemetry">
      {/* ── Section Header ── */}
      <div className="section-header-row">
        <div className="section-title-group">
          <div className="eeg-header-icon-wrap">
            <BrainCircuit size={18} />
          </div>
          <div>
            <h3 className="section-title">Diagnostic EEG Telemetry &amp; ML Spectrograms</h3>
            <p className="section-subtitle">
              Raw electroencephalograms, automated seizure detection, and ML probability windows for <strong>{patientName}</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-outline btn-sm btn-eeg-upload-cta"
          onClick={onOpenUploadModal}
          disabled={!isVerified}
          title={!isVerified ? 'PMDC verification required' : 'Upload new EEG session'}
        >
          <UploadCloud size={14} />
          <span>Upload Diagnostic EEG</span>
        </button>
      </div>

      {/* ── Sessions List Content ── */}
      <div className="eeg-content-container">
        {isLoading ? (
          <div className="eeg-loading-state">
            <Loader2 size={24} className="animate-spin loading-spinner" />
            <span>Loading EEG telemetry sessions...</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="eeg-empty-state">
            <div className="empty-brain-icon-wrap">
              <BrainCircuit size={32} />
            </div>
            <h4>No Diagnostic EEG Recordings Found</h4>
            <p>
              Upload an EDF, BDF, CSV, or parquet EEG file to perform AI neural inference and spectrogram window classification.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-md"
              onClick={onOpenUploadModal}
              disabled={!isVerified}
            >
              <UploadCloud size={15} />
              <span>Upload Patient's First EEG</span>
            </button>
          </div>
        ) : (
          <div className="eeg-sessions-list" role="list">
            {sessions.map((session) => {
              const isDoctorUpload = session.uploaded_by_user_id === currentUser?.id;
              const isShared = session.is_shared_with_patient !== false;

              return (
                <div key={session.id} className="eeg-session-row-card" role="listitem">
                  {/* Left: File details & Date */}
                  <div className="eeg-session-left">
                    <div className="eeg-file-icon-wrap">
                      <FileSpreadsheet size={20} />
                    </div>
                    <div>
                      <div className="eeg-filename-row">
                        <span className="eeg-filename">{session.original_filename}</span>
                        <span className={`eeg-status-badge ${session.status?.toLowerCase() || 'completed'}`}>
                          {session.status || 'COMPLETED'}
                        </span>
                      </div>
                      <div className="eeg-meta-details">
                        <Calendar size={11} />
                        <span>
                          {new Date(session.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {session.file_size_bytes && (
                          <span>· {(session.file_size_bytes / 1024).toFixed(1)} KB</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Visibility Controls & Analysis Action */}
                  <div className="eeg-session-right">
                    {/* Origin & Sharing Pill */}
                    {!isDoctorUpload ? (
                      <span className="eeg-origin-tag patient-uploaded" title="Uploaded directly by patient">
                        ● Uploaded by Patient
                      </span>
                    ) : (
                      <div className="eeg-visibility-controls">
                        {isShared ? (
                          <span className="eeg-origin-tag doctor-shared" title="Visible to patient on their portal">
                            <Eye size={12} />
                            <span>Shared with Patient</span>
                          </span>
                        ) : (
                          <span className="eeg-origin-tag doctor-private" title="Private to doctor console only">
                            <Lock size={12} />
                            <span>🔒 Doctor Review Only</span>
                          </span>
                        )}

                        <button
                          type="button"
                          className="btn btn-ghost btn-xs btn-toggle-vis"
                          onClick={() => onToggleVisibility(session.id, isShared)}
                          disabled={isTogglingVisibility}
                          title="Toggle patient portal visibility for this EEG recording"
                        >
                          {isShared ? 'Make Private' : 'Share with Patient'}
                        </button>
                      </div>
                    )}

                    {/* View Spectrogram Action */}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm btn-view-spectrogram"
                      onClick={() => onSelectSession(session.id)}
                    >
                      <BrainCircuit size={14} />
                      <span>View ML Spectrogram &amp; Probabilities</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
