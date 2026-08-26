import React from 'react';
import { motion } from 'framer-motion';
import { BrainCircuit, X } from 'lucide-react';
import { EEGUploadZone } from '../../eeg/components/EEGUploadZone';

interface UploadEEGModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientUserId?: number;
  patientName: string;
  onUploadSuccess: () => void;
}

export const UploadEEGModal: React.FC<UploadEEGModalProps> = ({
  isOpen,
  onClose,
  patientUserId,
  patientName,
  onUploadSuccess,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="glass-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-4)',
        zIndex: 1000,
      }}
    >
      <motion.div
        className="glass-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.95, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        transition={{ duration: 0.2 }}
        style={{
          width: '100%',
          maxWidth: '660px',
          background: '#ffffff',
          borderRadius: '20px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '20px 24px',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(37, 99, 235, 0.1)',
                color: '#2563eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BrainCircuit size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Upload Diagnostic EEG Recording
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                Assigning recording for patient: <strong>{patientName}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '6px',
              borderRadius: '8px',
            }}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body with EEGUploadZone */}
        <div style={{ padding: '24px' }}>
          <EEGUploadZone
            patientUserId={patientUserId}
            onUploadSuccess={() => {
              onUploadSuccess();
              onClose();
            }}
          />
        </div>
      </motion.div>
    </div>
  );
};
