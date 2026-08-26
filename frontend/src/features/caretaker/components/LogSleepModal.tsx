import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Moon, Plus, Loader2, X } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import type { SleepLogCreate } from '../../../api/lifestyle';
import type { ConnectedPatient } from '../../../api/connections';

interface LogSleepModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: ConnectedPatient;
  onSubmit: (data: SleepLogCreate) => void;
  isLoading?: boolean;
}

export const LogSleepModal: React.FC<LogSleepModalProps> = ({
  isOpen,
  onClose,
  patient,
  onSubmit,
  isLoading = false,
}) => {
  const [form, setForm] = useState<SleepLogCreate>({
    slept_at: new Date(Date.now() - 8 * 3600 * 1000).toISOString().slice(0, 16),
    woke_at: new Date().toISOString().slice(0, 16),
    quality: 4,
    notes: '',
  });

  if (!isOpen) return null;

  return (
    <div
      className="glass-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-sleep-title"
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
              <Moon size={20} />
            </div>
            <div>
              <h3 id="log-sleep-title" className="modal-title">
                Record Sleep Duration &amp; Quality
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
          <div className="form-grid-2">
            <Input
              id="c_sleep_at"
              type="datetime-local"
              label="Bedtime / Slept At"
              required
              value={form.slept_at}
              onChange={(e) => setForm((p) => ({ ...p, slept_at: e.target.value }))}
            />
            <Input
              id="c_wake_at"
              type="datetime-local"
              label="Wake Time"
              required
              value={form.woke_at}
              onChange={(e) => setForm((p) => ({ ...p, woke_at: e.target.value }))}
            />
          </div>

          <Select
            id="c_sleep_quality"
            label="Observed Sleep Quality"
            value={String(form.quality || 4)}
            onChange={(val) => setForm((p) => ({ ...p, quality: Number(val) }))}
            options={[
              { value: '5', label: '5 — Very Restful / Deep Sleep' },
              { value: '4', label: '4 — Restful / Normal Sleep' },
              { value: '3', label: '3 — Moderate / Light Rest' },
              { value: '2', label: '2 — Restless / Interrupted Sleep' },
              { value: '1', label: '1 — Severe Insomnia / Frequent Awakenings' },
            ]}
          />

          <Input
            id="c_sleep_notes"
            label="Caregiver Notes / Interruptions"
            placeholder="E.g., woke up twice at 3 AM, took evening medication on time..."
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
              <span>Save Sleep Record</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
