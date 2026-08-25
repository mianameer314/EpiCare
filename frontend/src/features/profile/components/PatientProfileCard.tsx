import { useState, useEffect, useMemo, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Plus,
  Edit3,
  Loader2,
  Save,
} from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { usersApi, type PatientProfileData } from '../../../api/users';
import { useToast } from '../../../providers/ToastProvider';
import { COMMON_EPILEPSY_TRIGGERS, POPULAR_TIMEZONES, detectLocalTimezone } from '../utils/constants';
import { validateField, parseBackendError, type ValidationErrors } from '../utils/validation';
import { isPatientDirtyCheck } from '../utils/profileUtils';

interface PatientProfileCardProps {
  initialProfile?: PatientProfileData | null;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function PatientProfileCard({
  initialProfile,
  isEditing,
  setIsEditing,
  onDirtyChange,
}: PatientProfileCardProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [patientForm, setPatientForm] = useState<PatientProfileData>({
    date_of_birth: '',
    gender: 'Male',
    blood_type: '',
    city: '',
    primary_diagnosis: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    known_triggers: [],
    notes: '',
    timezone: 'UTC',
  });

  const [customTriggerInput, setCustomTriggerInput] = useState('');
  const [profileError, setProfileError] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});

  // Sync initial data from query
  useEffect(() => {
    if (initialProfile) {
      setPatientForm((prev) => ({ ...prev, ...initialProfile }));
    }
  }, [initialProfile]);

  const isPatientDirty = useMemo(() => {
    return isPatientDirtyCheck(initialProfile, patientForm);
  }, [initialProfile, patientForm]);

  useEffect(() => {
    onDirtyChange?.(isPatientDirty);
  }, [isPatientDirty, onDirtyChange]);

  const detectedTz = useMemo(() => detectLocalTimezone(), []);
  const allTimezoneOptions = useMemo(() => {
    const current = patientForm.timezone || detectedTz;
    const list = [...POPULAR_TIMEZONES];
    if (current && !list.some((tz) => tz.value === current)) {
      list.unshift({ value: current, label: `📍 Current Setting: ${current}` });
    }
    return list;
  }, [patientForm.timezone, detectedTz]);

  const updatePatientMutation = useMutation({
    mutationFn: (data: PatientProfileData) => usersApi.updatePatientProfile(data),
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(['profile', 'patient'], updatedProfile);
      queryClient.invalidateQueries({ queryKey: ['profile', 'patient'] });
      toast.success('Patient clinical profile saved successfully!');
      setIsEditing(false);
      setProfileError('');
      setErrors({});
    },
    onError: (err: any) => {
      const { fieldErrors, generalError } = parseBackendError(err);
      setErrors(fieldErrors);
      setProfileError(generalError);
    },
  });

  const handlePatientSubmit = (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');

    const normalizedBlood = patientForm.blood_type?.trim().toUpperCase().replace(/^0/, 'O') || '';
    const cleanDob = patientForm.date_of_birth || '';

    const formErrors: ValidationErrors = {
      date_of_birth: validateField('date_of_birth', cleanDob),
      blood_type: validateField('blood_type', normalizedBlood),
      emergency_contact_phone: validateField('emergency_contact_phone', patientForm.emergency_contact_phone || ''),
      primary_diagnosis: validateField('primary_diagnosis', patientForm.primary_diagnosis || ''),
      city: validateField('city', patientForm.city || ''),
      emergency_contact_name: validateField('emergency_contact_name', patientForm.emergency_contact_name || ''),
      emergency_contact_relation: validateField('emergency_contact_relation', patientForm.emergency_contact_relation || ''),
    };

    const activeErrors = Object.entries(formErrors).filter(([_, msg]) => !!msg);

    if (activeErrors.length > 0) {
      setErrors(formErrors);
      setProfileError('Please correct the highlighted fields with red warnings below.');
      const firstInvalidId = `p_${activeErrors[0][0].replace('emergency_contact_', 'em_')}`;
      const el = document.getElementById(firstInvalidId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      return;
    }

    setErrors({});
    updatePatientMutation.mutate({
      ...patientForm,
      blood_type: normalizedBlood || null,
      city: patientForm.city?.trim() || null,
      primary_diagnosis: patientForm.primary_diagnosis?.trim() || null,
      emergency_contact_name: patientForm.emergency_contact_name?.trim() || null,
      emergency_contact_relation: patientForm.emergency_contact_relation?.trim() || null,
      emergency_contact_phone: patientForm.emergency_contact_phone?.trim() || null,
      notes: patientForm.notes?.trim() || null,
    });
  };

  const toggleTrigger = (trigger: string) => {
    const current = patientForm.known_triggers || [];
    if (current.includes(trigger)) {
      setPatientForm((p) => ({
        ...p,
        known_triggers: current.filter((t) => t !== trigger),
      }));
    } else {
      setPatientForm((p) => ({
        ...p,
        known_triggers: [...current, trigger],
      }));
    }
  };

  const addCustomTrigger = (e: KeyboardEvent | MouseEvent) => {
    if ('key' in e && e.key !== 'Enter') return;
    e.preventDefault();
    const trimmed = customTriggerInput.trim();
    if (!trimmed) return;
    const current = patientForm.known_triggers || [];
    if (!current.includes(trimmed)) {
      setPatientForm((p) => ({
        ...p,
        known_triggers: [...current, trimmed],
      }));
    }
    setCustomTriggerInput('');
  };

  const handleCancel = () => {
    if (initialProfile) {
      setPatientForm((p) => ({ ...p, ...initialProfile }));
    }
    setIsEditing(false);
    setProfileError('');
    setErrors({});
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Activity size={18} style={{ color: 'var(--color-primary)' }} />
          <h3>Patient Medical & Seizure Profile</h3>
        </div>
      </div>

      {profileError && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{profileError}</span>
        </div>
      )}

      {!isEditing ? (
        <div>
          {/* 1. Clinical Demographics View */}
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
              1. Clinical Demographics
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Date of Birth</div>
                <div id="p_dob" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.date_of_birth || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Gender</div>
                <div id="p_gender" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.gender || 'Male'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Blood Group</div>
                <div id="p_blood" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.blood_type || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>City / Region</div>
                <div id="p_city" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.city || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Diagnosis View */}
          <div style={{ marginBottom: 'var(--space-4)', borderTop: '1px solid rgba(45, 90, 63, 0.08)', paddingTop: 'var(--space-3)' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
              2. Epilepsy Classification & Diagnosis
            </h4>
            <div id="p_diag" style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--color-text-main)' }}>
              {patientForm.primary_diagnosis || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>No primary diagnosis entered</span>}
            </div>
          </div>

          {/* 3. Emergency Contact View */}
          <div style={{ padding: 'var(--space-4)', background: 'rgba(239, 68, 68, 0.03)', borderRadius: 'var(--radius-lg)', border: '1px solid rgba(239, 68, 68, 0.15)', marginBottom: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: 'var(--space-3)', color: '#dc2626' }}>
              <ShieldAlert size={16} />
              <h4 style={{ margin: 0, fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700 }}>
                3. Emergency Crisis Contact (For SOS Dispatch)
              </h4>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Emergency Contact Name</div>
                <div id="p_em_name" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.emergency_contact_name || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Relationship</div>
                <div id="p_em_rel" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {patientForm.emergency_contact_relation || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Emergency Phone</div>
                <div id="p_em_phone" style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: '#dc2626' }}>
                  {patientForm.emergency_contact_phone || <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Not provided</span>}
                </div>
              </div>
            </div>
          </div>

          {/* 4. Known Triggers View */}
          <div style={{ marginBottom: 'var(--space-4)', borderTop: '1px solid rgba(45, 90, 63, 0.08)', paddingTop: 'var(--space-3)' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
              4. Known Seizure Triggers
            </h4>
            <div id="p_triggers" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {patientForm.known_triggers && patientForm.known_triggers.length > 0 ? (
                patientForm.known_triggers.map((trig) => (
                  <span
                    key={trig}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 12px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      background: 'linear-gradient(135deg, #15803d, #166534)',
                      color: '#ffffff',
                      boxShadow: '0 2px 6px rgba(22, 101, 52, 0.15)',
                    }}
                  >
                    <CheckCircle2 size={12} />
                    <span>{trig}</span>
                  </span>
                ))
              ) : (
                <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic', fontSize: 'var(--text-sm)' }}>
                  No specific triggers logged yet
                </span>
              )}
            </div>
          </div>

          {/* 5. Timezone & Notes View */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)', borderTop: '1px solid rgba(45, 90, 63, 0.08)', paddingTop: 'var(--space-3)' }}>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Preferred Timezone</div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{patientForm.timezone || detectedTz}</div>
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Additional Clinical Notes</div>
              <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)', color: patientForm.notes ? 'var(--color-text-main)' : 'var(--color-text-muted)' }}>
                {patientForm.notes || <span style={{ fontStyle: 'italic' }}>No additional notes</span>}
              </div>
            </div>
          </div>

          {/* Edit Button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)', borderTop: '1px solid rgba(45, 90, 63, 0.08)', paddingTop: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setIsEditing(true)}
            >
              <Edit3 size={13} />
              <span>Edit Medical Profile</span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handlePatientSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Demographics */}
          <div>
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
              1. Clinical Demographics
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
              <Input
                id="p_dob"
                type="date"
                label="Date of Birth"
                required
                value={patientForm.date_of_birth || ''}
                error={errors.date_of_birth}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm(p => ({ ...p, date_of_birth: val }));
                  setErrors(prev => ({ ...prev, date_of_birth: validateField('date_of_birth', val) }));
                }}
              />
              <Select
                id="p_gender"
                label="Gender"
                value={patientForm.gender || 'Male'}
                onChange={(val) => setPatientForm(p => ({ ...p, gender: val as any }))}
                options={[
                  { value: 'Male', label: 'Male' },
                  { value: 'Female', label: 'Female' },
                  { value: 'Other', label: 'Other' },
                  { value: 'Prefer not to say', label: 'Prefer not to say' },
                ]}
              />
              <Input
                id="p_blood"
                label="Blood Group (e.g. O+, A+, B+, AB-)"
                placeholder="e.g. O+, A+, B+, AB-"
                value={patientForm.blood_type || ''}
                error={errors.blood_type}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/^0/, 'O');
                  setPatientForm(p => ({ ...p, blood_type: val }));
                  setErrors(prev => ({ ...prev, blood_type: validateField('blood_type', val) }));
                }}
              />
              <Input
                id="p_city"
                label="City / Region"
                placeholder="e.g. Islamabad, Pakistan"
                value={patientForm.city || ''}
                error={errors.city}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm(p => ({ ...p, city: val }));
                  setErrors(prev => ({ ...prev, city: validateField('city', val) }));
                }}
              />
            </div>
          </div>

          {/* Diagnosis */}
          <div>
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
              2. Epilepsy Classification & Diagnosis
            </h4>
            <Input
              id="p_diag"
              label="Primary Diagnosis / Seizure Type"
              placeholder="e.g. Focal Aware Seizures, Temporal Lobe Epilepsy, Generalized Tonic-Clonic"
              value={patientForm.primary_diagnosis || ''}
              error={errors.primary_diagnosis}
              onChange={(e) => {
                const val = e.target.value;
                setPatientForm(p => ({ ...p, primary_diagnosis: val }));
                setErrors(prev => ({ ...prev, primary_diagnosis: validateField('primary_diagnosis', val) }));
              }}
            />
          </div>

          {/* Emergency Contact */}
          <div style={{ padding: 'var(--space-4)', background: 'rgba(239, 68, 68, 0.03)', borderRadius: 'var(--radius-lg)', border: '1px solid rgba(239, 68, 68, 0.15)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: 'var(--space-3)', color: '#dc2626' }}>
              <ShieldAlert size={16} />
              <h4 style={{ margin: 0, fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700 }}>
                3. Emergency Crisis Contact (For SOS Dispatch)
              </h4>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
              <Input
                id="p_em_name"
                label="Emergency Contact Name"
                placeholder="e.g. Sarah Khan"
                value={patientForm.emergency_contact_name || ''}
                error={errors.emergency_contact_name}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm(p => ({ ...p, emergency_contact_name: val }));
                  setErrors(prev => ({ ...prev, emergency_contact_name: validateField('emergency_contact_name', val) }));
                }}
              />
              <Input
                id="p_em_rel"
                label="Relationship to Patient"
                placeholder="e.g. Mother, Spouse, Guardian, Brother"
                value={patientForm.emergency_contact_relation || ''}
                error={errors.emergency_contact_relation}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm(p => ({ ...p, emergency_contact_relation: val }));
                  setErrors(prev => ({ ...prev, emergency_contact_relation: validateField('emergency_contact_relation', val) }));
                }}
              />
              <Input
                id="p_em_phone"
                label="Emergency Phone Number"
                placeholder="e.g. +923001234567"
                value={patientForm.emergency_contact_phone || ''}
                error={errors.emergency_contact_phone}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm(p => ({ ...p, emergency_contact_phone: val }));
                  setErrors(prev => ({ ...prev, emergency_contact_phone: validateField('emergency_contact_phone', val) }));
                }}
              />
            </div>
          </div>

          {/* Known Seizure Triggers */}
          <div id="p_triggers">
            <h4 style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
              4. Known Seizure Triggers (Tap to Toggle)
            </h4>
            <div className="trigger-picker-grid">
              {COMMON_EPILEPSY_TRIGGERS.map((trigger) => {
                const isSelected = (patientForm.known_triggers || []).includes(trigger);
                return (
                  <button
                    key={trigger}
                    type="button"
                    className={`trigger-pill-toggle ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleTrigger(trigger)}
                  >
                    {isSelected ? <CheckCircle2 size={13} /> : <Plus size={13} />}
                    <span>{trigger}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Trigger Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
              <input
                type="text"
                placeholder="Add custom trigger and press Add..."
                value={customTriggerInput}
                onChange={(e) => setCustomTriggerInput(e.target.value)}
                onKeyDown={addCustomTrigger}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid rgba(45, 90, 63, 0.2)',
                  background: 'rgba(255, 255, 255, 0.9)',
                  fontSize: 'var(--text-xs)',
                  outline: 'none',
                  width: '100%',
                  maxWidth: '260px',
                  minWidth: 0,
                }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={addCustomTrigger}
                style={{ fontSize: '11px', padding: '5px 12px', borderRadius: 'var(--radius-full)' }}
              >
                + Add Custom
              </button>
            </div>
          </div>

          {/* Clinical Notes & Timezone */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label htmlFor="p_tz" className="input-label" style={{ margin: 0 }}>
                  Preferred Timezone
                </label>
                <button
                  type="button"
                  className="profile-autodetect-btn"
                  onClick={() => setPatientForm((p) => ({ ...p, timezone: detectLocalTimezone() }))}
                  title="Auto-detect timezone from your device"
                >
                  Auto-Detect Local Time
                </button>
              </div>
              <Select
                id="p_tz"
                label=""
                value={patientForm.timezone || detectedTz}
                onChange={(val) => setPatientForm((p) => ({ ...p, timezone: val }))}
                options={allTimezoneOptions}
              />
            </div>

            <Input
              id="p_notes"
              label="Additional Clinical Notes"
              placeholder="e.g. Aura sensations, post-ictal confusion details..."
              value={patientForm.notes || ''}
              onChange={(e) => setPatientForm(p => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={updatePatientMutation.isPending || !isPatientDirty}
              style={{
                opacity: !isPatientDirty && !updatePatientMutation.isPending ? 0.5 : 1,
                cursor: !isPatientDirty && !updatePatientMutation.isPending ? 'not-allowed' : 'pointer',
              }}
            >
              {updatePatientMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>Save Medical Details</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
