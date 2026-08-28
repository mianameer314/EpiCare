import React, { useState, useEffect } from 'react';
import {
  BrainCircuit,
  Play,
  CheckCircle2,
  AlertCircle,
  Clock,
  FileCode2,
  Loader2,
  BarChart2,
  Trash2,
  Cpu,
  XCircle,
} from 'lucide-react';
import { eegApi, type EegSession } from '../../../api/eeg';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../providers/ToastProvider';

/* ────────────────────────────────────────────────────
   EEG Session Card — Single Recording item, Async Job, Live Progress & Cancel
   ──────────────────────────────────────────────────── */

interface EEGSessionCardProps {
  session: EegSession;
  onViewResults: (sessionId: number) => void;
  onAnalysisComplete: () => void;
  onDeleted?: () => void;
}

const statusConfig: Record<string, { label: string; bg: string; color: string; icon: React.ReactNode }> = {
  UPLOADED: { label: 'Validated & Stored', bg: 'var(--color-primary-50)', color: 'var(--color-primary)', icon: <FileCode2 size={13} /> },
  QUEUED: { label: 'Ready for Analysis', bg: 'var(--color-primary-50)', color: 'var(--color-primary)', icon: <Clock size={13} /> },
  VALIDATING: { label: 'Validating', bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', icon: <Clock size={13} /> },
  INVALID: { label: 'Invalid File', bg: 'var(--color-error-bg)', color: 'var(--color-error)', icon: <AlertCircle size={13} /> },
  PREPROCESSING: { label: 'Preprocessing', bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', icon: <Loader2 size={13} className="animate-spin" /> },
  INFERENCE_RUNNING: { label: 'AI Inference', bg: 'var(--color-secondary-50)', color: 'var(--color-secondary)', icon: <Loader2 size={13} className="animate-spin" /> },
  REPORT_GENERATING: { label: 'Compiling Report', bg: 'var(--color-primary-50)', color: 'var(--color-primary)', icon: <Loader2 size={13} className="animate-spin" /> },
  COMPLETED: { label: 'Analyzed', bg: 'var(--color-success-bg)', color: 'var(--color-success)', icon: <CheckCircle2 size={13} /> },
  FAILED: { label: 'Retryable Failure', bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', icon: <AlertCircle size={13} /> },
};

const PIPELINE_STAGES = [
  { key: 'QUEUED', label: 'Queued', progress: 15 },
  { key: 'VALIDATING', label: 'Signal Validation', progress: 35 },
  { key: 'PREPROCESSING', label: 'STFT Spectrogram', progress: 65 },
  { key: 'INFERENCE_RUNNING', label: 'Neural Classifier', progress: 88 },
  { key: 'REPORT_GENERATING', label: 'Finalizing Report', progress: 96 },
];

export function EEGSessionCard({ session, onViewResults, onAnalysisComplete, onDeleted }: EEGSessionCardProps) {
  const [currentSession, setCurrentSession] = useState<EegSession>(session);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const toast = useToast();

  const currentStatus = currentSession.status;
  const isActivelyWorking = ['VALIDATING', 'PREPROCESSING', 'INFERENCE_RUNNING', 'REPORT_GENERATING'].includes(currentStatus) || isAnalyzing;

  // Sync prop changes only when not actively polling or when prop is terminal
  useEffect(() => {
    if (!isActivelyWorking || session.status === 'COMPLETED' || session.status === 'FAILED') {
      setCurrentSession(session);
    }
  }, [session, isActivelyWorking]);

  // Active stage progress calculations
  const activeStage = PIPELINE_STAGES.find((s) => s.key === currentStatus);
  const currentProgress = currentStatus === 'COMPLETED' ? 100 : activeStage?.progress || (isAnalyzing ? 20 : 0);

  /* ── Background Job Polling Loop (Finding 3) ── */
  useEffect(() => {
    if (!isActivelyWorking) return;

    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const updated = await eegApi.getSession(session.id);
        if (!isMounted) return;
        setCurrentSession(updated);

        if (updated.status === 'COMPLETED') {
          clearInterval(interval);
          setIsAnalyzing(false);
          onAnalysisComplete();
          toast.success('EEG neural analysis completed.');
        } else if (updated.status === 'FAILED' || updated.status === 'INVALID') {
          clearInterval(interval);
          setIsAnalyzing(false);
          setErrorMessage(updated.error_message || 'Analysis pipeline failed.');
          toast.error('Analysis failed: ' + (updated.error_message || 'Unknown error'));
        }
      } catch {
        // Transient network error during poll
      }
    }, 1200);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isActivelyWorking, session.id, onAnalysisComplete, toast]);

  const handleRunAnalysis = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsAnalyzing(true);
    setErrorMessage('');
    try {
      // Trigger non-blocking async worker execution
      await eegApi.analyzeSession(session.id, true);
      toast.info('EEG analysis started in background worker.');
    } catch (err: any) {
      const serverDetail =
        err?.response?.data?.message ||
        err?.response?.data?.detail?.message ||
        (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : null) ||
        err?.message ||
        '';

      if (
        serverDetail.includes('MODEL_NOT_TRAINED') ||
        (serverDetail.includes('model') && serverDetail.includes('weights'))
      ) {
        const fallbackMsg = 'AI Seizure model weights pending. Inference will run once weights are available.';
        setErrorMessage(fallbackMsg);
        toast.info(fallbackMsg);
      } else {
        const displayErr = serverDetail || 'Analysis pipeline could not be started.';
        setErrorMessage(displayErr);
        toast.error(displayErr);
      }
      setIsAnalyzing(false);
    }
  };

  const handleCancelAnalysis = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsCancelling(true);
    try {
      const updated = await eegApi.cancelAnalysis(session.id);
      setCurrentSession(updated);
      setIsAnalyzing(false);
      toast.info('EEG analysis cancelled.');
    } catch {
      setIsAnalyzing(false);
      setCurrentSession((prev) => ({ ...prev, status: 'UPLOADED' }));
      toast.info('Analysis cancelled.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await eegApi.deleteSession(session.id);
      setConfirmDeleteOpen(false);
      toast.delete('EEG recording deleted.');
      if (onDeleted) {
        onDeleted();
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to delete EEG recording.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const status = statusConfig[currentStatus] || statusConfig.UPLOADED;
  const date = new Date(currentSession.created_at);
  const val = currentSession.validation_result;

  return (
    <>
      <div className="eeg-session-card glass-card">
        <div className="eeg-session-header">
          <div className="eeg-session-info">
            <div className="eeg-session-icon">
              <BrainCircuit size={20} />
            </div>
            <div className="eeg-session-title-block">
              <h4 className="eeg-session-filename" title={currentSession.original_filename}>
                {currentSession.original_filename}
              </h4>
              <span className="eeg-session-time">
                {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                {' · '}
                {date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          <span
            className="eeg-session-badge"
            style={{
              background: status.bg,
              color: status.color,
            }}
          >
            {status.icon}
            <span>{status.label}</span>
          </span>
        </div>

        {/* ── Technical Metadata tags ── */}
        {val && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {val.duration_seconds !== null && (
              <span className="glass-badge" style={{ fontSize: 'var(--text-xs)' }}>
                ⏱️ {val.duration_seconds.toFixed(0)}s duration
              </span>
            )}
            {val.sampling_rate !== null && (
              <span className="glass-badge" style={{ fontSize: 'var(--text-xs)' }}>
                ⚡ {val.sampling_rate} Hz
              </span>
            )}
            {val.channels_found !== null && (
              <span className="glass-badge" style={{ fontSize: 'var(--text-xs)' }}>
                🧠 {val.channels_found} channels
              </span>
            )}
          </div>
        )}

        {/* ── Multi-Stage Live Progress Bar & Cancel Action ── */}
        {isActivelyWorking && (
          <div className="eeg-analysis-progress-box">
            <div className="eeg-progress-header">
              <span className="eeg-progress-status-text">
                <Loader2 size={13} className="animate-spin" style={{ color: 'var(--color-primary)' }} />
                <span>{activeStage?.label || 'Processing Brainwave Data...'}</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>{currentProgress}%</span>
                <button
                  type="button"
                  onClick={handleCancelAnalysis}
                  disabled={isCancelling}
                  title="Cancel Analysis"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '2px 6px',
                    color: 'var(--color-error)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontSize: '11px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 600,
                  }}
                >
                  <XCircle size={13} />
                  <span>Cancel</span>
                </button>
              </div>
            </div>

            <div className="eeg-progress-track">
              <div
                className="eeg-progress-fill"
                style={{ width: `${currentProgress}%` }}
              />
            </div>

            <div className="eeg-progress-stages">
              <span className={`eeg-stage-pill ${['QUEUED', 'VALIDATING', 'PREPROCESSING', 'INFERENCE_RUNNING', 'REPORT_GENERATING'].includes(currentStatus) ? 'active' : ''}`}>
                <span className="eeg-stage-dot" />
                <span>Validation</span>
              </span>
              <span className={`eeg-stage-pill ${['PREPROCESSING', 'INFERENCE_RUNNING', 'REPORT_GENERATING'].includes(currentStatus) ? 'active' : ''}`}>
                <span className="eeg-stage-dot" />
                <span>Spectrogram</span>
              </span>
              <span className={`eeg-stage-pill ${['INFERENCE_RUNNING', 'REPORT_GENERATING'].includes(currentStatus) ? 'active' : ''}`}>
                <span className="eeg-stage-dot" />
                <span>ONNX Neural Model</span>
              </span>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            style={{
              padding: '8px 12px',
              background: 'rgba(217, 119, 6, 0.08)',
              border: '1px solid rgba(217, 119, 6, 0.25)',
              borderRadius: 'var(--radius-md)',
              fontSize: '11px',
              color: '#b45309',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '6px',
              lineHeight: 1.4,
            }}
          >
            <Cpu size={14} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ── Actions ── */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', marginTop: 'auto', paddingTop: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setConfirmDeleteOpen(true);
            }}
            disabled={isActivelyWorking}
            title="Delete this recording"
            style={{
              color: 'var(--color-error)',
              borderColor: 'rgba(220, 38, 38, 0.2)',
              padding: '5px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
            }}
          >
            <Trash2 size={13} />
            <span>Delete</span>
          </button>

          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            {currentStatus === 'COMPLETED' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onViewResults(session.id)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}
              >
                <BarChart2 size={14} />
                <span>View Analysis</span>
              </button>
            ) : isActivelyWorking ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleCancelAnalysis}
                  disabled={isCancelling}
                  title="Cancel Analysis"
                  style={{
                    color: 'var(--color-error)',
                    borderColor: 'rgba(220, 38, 38, 0.3)',
                    padding: '5px 10px',
                    fontSize: '11px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <XCircle size={13} />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}
                >
                  <Loader2 size={14} className="animate-spin" />
                  <span>Analyzing...</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleRunAnalysis}
                disabled={currentStatus === 'INVALID'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}
              >
                <Play size={14} />
                <span>Run AI Analysis</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Delete Confirmation Dialog ── */}
      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="Delete EEG Recording"
        message={`Are you sure you want to delete "${currentSession.original_filename}"? This will permanently remove the recording and any associated analysis reports.`}
        confirmText="Delete Recording"
        confirmVariant="danger"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
