import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Pill, X, ShieldAlert, Loader2, PlusCircle, Check } from 'lucide-react';
import type { MedicationCreate } from '../../../api/medications';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';

interface PrescribeMedicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName: string;
  onPrescribe: (data: MedicationCreate) => void;
  isPending?: boolean;
  errorMessage?: string;
}

const AED_DRUG_PRESETS = [
  { name: 'Levetiracetam (Keppra)', dosage: '500mg', freq: 'Twice daily (BID)' },
  { name: 'Lamotrigine (Lamictal)', dosage: '100mg', freq: 'Twice daily (BID)' },
  { name: 'Sodium Valproate (Depakote)', dosage: '500mg', freq: 'Twice daily (BID)' },
  { name: 'Carbamazepine (Tegretol)', dosage: '200mg', freq: 'Twice daily (BID)' },
  { name: 'Topiramate (Topamax)', dosage: '50mg', freq: 'Twice daily (BID)' },
  { name: 'Lacosamide (Vimpat)', dosage: '100mg', freq: 'Twice daily (BID)' },
];

const DOSAGE_PRESETS = ['250mg', '500mg', '750mg', '1000mg', '1500mg'];

export const PrescribeMedicationModal: React.FC<PrescribeMedicationModalProps> = ({
  isOpen,
  onClose,
  patientName,
  onPrescribe,
  isPending = false,
  errorMessage = '',
}) => {
  const [form, setForm] = useState<MedicationCreate>({
    name: '',
    dosage: '500mg',
    frequency: 'Twice daily (BID)',
    intake_timing: 'With water after food',
    start_date: new Date().toISOString().split('T')[0],
    notes: '',
    is_active: true,
  });
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLocalError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePresetSelect = (preset: { name: string; dosage: string; freq: string }) => {
    setForm((p) => ({
      ...p,
      name: preset.name,
      dosage: preset.dosage,
      frequency: preset.freq,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (!form.name.trim()) {
      setLocalError('Medication name is required.');
      return;
    }
    if (!form.dosage.trim()) {
      setLocalError('Dosage amount is required.');
      return;
    }

    onPrescribe(form);
  };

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
        className="glass-modal doc-prescribe-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.95, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        transition={{ duration: 0.2 }}
        style={{
          width: '100%',
          maxWidth: '540px',
          background: '#ffffff',
          borderRadius: '20px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* ── Modal Header ── */}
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
                background: 'rgba(22, 101, 52, 0.1)',
                color: '#166534',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Pill size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Prescribe AED Regimen
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                Assigning antiepileptic drug for <strong>{patientName}</strong>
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

        {/* ── Modal Body ── */}
        <div style={{ padding: '24px', maxHeight: '80vh', overflowY: 'auto' }}>
          {(localError || errorMessage) && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '16px',
              }}
            >
              <ShieldAlert size={16} />
              <span>{localError || errorMessage}</span>
            </div>
          )}

          {/* Quick Antiepileptic Drug Shortcuts */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '8px' }}>
              ⚡ Quick AED Presets:
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {AED_DRUG_PRESETS.map((p) => {
                const isSelected = form.name === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => handlePresetSelect(p)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '8px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      border: isSelected ? '1px solid #166534' : '1px solid #cbd5e1',
                      background: isSelected ? '#f0fdf4' : '#f8fafc',
                      color: isSelected ? '#166534' : '#334155',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {isSelected && <Check size={12} />}
                    <span>{p.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Input
              id="doc_prescribe_name"
              label="Antiepileptic Drug (AED) Name"
              placeholder="e.g. Levetiracetam, Lamotrigine, Sodium Valproate"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />

            <div>
              <Input
                id="doc_prescribe_dosage"
                label="Dosage Amount"
                placeholder="e.g. 500mg"
                required
                value={form.dosage}
                onChange={(e) => setForm((p) => ({ ...p, dosage: e.target.value }))}
              />
              <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                {DOSAGE_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, dosage: d }))}
                    style={{
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      background: form.dosage === d ? '#166534' : '#f1f5f9',
                      color: form.dosage === d ? '#ffffff' : '#475569',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <Select
              id="doc_prescribe_freq"
              label="Dosing Frequency"
              value={form.frequency}
              onChange={(val) => setForm((p) => ({ ...p, frequency: val }))}
              options={[
                { value: 'Once daily (QD)', label: 'Once daily (QD) — Morning or Night' },
                { value: 'Twice daily (BID)', label: 'Twice daily (BID) — Morning & Night' },
                { value: 'Three times daily (TID)', label: 'Three times daily (TID) — Morning, Afternoon & Night' },
                { value: 'As needed (PRN)', label: 'As needed (PRN) — Seizure cluster / Rescue dose' },
              ]}
            />

            <Input
              id="doc_prescribe_timing"
              label="Intake Timing Instructions"
              placeholder="e.g. With water after food, 12 hours apart"
              value={form.intake_timing || ''}
              onChange={(e) => setForm((p) => ({ ...p, intake_timing: e.target.value }))}
            />

            <Input
              id="doc_prescribe_notes"
              label="Physician Clinical Instructions"
              placeholder="e.g. Titrate weekly, report dizziness or rash immediately"
              value={form.notes || ''}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />

            <Input
              id="doc_prescribe_start"
              type="date"
              label="Prescription Start Date"
              value={form.start_date}
              onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
            />

            {/* Modal Actions */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
                marginTop: '12px',
                paddingTop: '16px',
                borderTop: '1px solid #e2e8f0',
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-md"
                onClick={onClose}
                disabled={isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={isPending}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {isPending ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={16} />}
                <span>Confirm &amp; Assign Regimen</span>
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
};
