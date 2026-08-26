import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Plus, Loader2, X } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import type { ManualSeizureLogCreate } from '../../../api/seizures';
import type { ConnectedPatient } from '../../../api/connections';

interface LogSeizureModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: ConnectedPatient;
  onSubmit: (data: ManualSeizureLogCreate) => void;
  isLoading?: boolean;
}

export const LogSeizureModal: React.FC<LogSeizureModalProps> = ({
  isOpen,
  onClose,
  patient,
  onSubmit,
  isLoading = false,
}) => {
  const [form, setForm] = useState<ManualSeizureLogCreate>({
    occurred_at: new Date().toISOString().slice(0, 16),
    duration_seconds: 60,
    seizure_type: 'Generalized Tonic-Clonic',
    notes: '',
  });

  if (!isOpen) return null;

  return (
    <div
      className="glass-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-seizure-title"
    >
      <motion.div
        className="glass-modal modal-md"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ duration: 0.2 }}
      >
        <div className="modal-header-row">
          <div className="modal-title-group">
            <div className="modal-icon-wrap" aria-hidden="true">
              <Activity size={20} />
            </div>
            <div>
              <h3 id="log-seizure-title" className="modal-title">
                Record Seizure Observation
              </h3>
              <p className="modal-subtitle">
                Logging on behalf of <strong>{patient.patient?.full_name}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(form);
          }}
          className="modal-form-body"
        >
          <Select
            id="c_seizure_type"
            label="Observed Seizure Classification"
            value={form.seizure_type}
            onChange={(val) => setForm((p) => ({ ...p, seizure_type: val }))}
            options={[
              { value: 'Generalized Tonic-Clonic', label: 'Generalized Tonic-Clonic (Grand Mal)' },
              { value: 'Absence Seizure', label: 'Absence Seizure (Petit Mal)' },
              { value: 'Focal Aware Seizure', label: 'Focal Aware Seizure' },
              { value: 'Focal Impaired Awareness', label: 'Focal Impaired Awareness' },
              { value: 'Myoclonic Seizure', label: 'Myoclonic Seizure' },
              { value: 'Atonic Seizure', label: 'Atonic (Drop Attack)' },
            ]}
          />

          <div className="form-grid-2">
            <Input
              id="c_seizure_time"
              type="datetime-local"
              label="Occurred At"
              required
              value={form.occurred_at}
              onChange={(e) => setForm((p) => ({ ...p, occurred_at: e.target.value }))}
            />
            <Input
              id="c_seizure_dur"
              type="number"
              label="Duration (Seconds)"
              min={1}
              required
              value={form.duration_seconds}
              onChange={(e) => setForm((p) => ({ ...p, duration_seconds: Number(e.target.value) }))}
            />
          </div>

          <Input
            id="c_seizure_notes"
            label="Caregiver Clinical Observations / Aura"
            placeholder="E.g., aura warning, jerking on left side, post-ictal confusion for 10 mins..."
            value={form.notes || ''}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          />

          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn btn-outline btn-md"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-md"
              disabled={isLoading}
            >
              {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              <span>Save Seizure Record</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
