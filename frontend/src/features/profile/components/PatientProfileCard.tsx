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
  Calendar,
  User,
  Droplet,
  MapPin,
  Stethoscope,
  Zap,
  Clock,
  FileText,
  PhoneCall,
  X,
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

    const newErrors: ValidationErrors = {};
    if (patientForm.date_of_birth) {
      const err = validateField('date_of_birth', patientForm.date_of_birth);
      if (err) newErrors.date_of_birth = err;
    }
    if (patientForm.blood_type) {
      const err = validateField('blood_type', patientForm.blood_type);
      if (err) newErrors.blood_type = err;
    }
    if (patientForm.emergency_contact_phone) {
      const err = validateField('emergency_contact_phone', patientForm.emergency_contact_phone);
      if (err) newErrors.emergency_contact_phone = err;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setProfileError('Please correct the highlighted validation errors.');
      return;
    }

    updatePatientMutation.mutate(patientForm);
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
    <div className="glass-panel profile-section-card">
      {/* ── Section Title Bar ── */}
      <div className="profile-section-header">
        <div className="profile-section-title-wrap">
          <div className="profile-section-icon-aura green">
            <Activity size={20} />
          </div>
          <div>
            <h3 className="profile-section-title">Medical &amp; Seizure Dossier</h3>
            <p className="profile-section-subtitle">
              Clinical classification, baseline demographics, emergency dispatch contact, and known triggers.
            </p>
          </div>
        </div>
      </div>

      {profileError && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{profileError}</span>
        </div>
      )}

      {!isEditing ? (
        <div className="profile-view-body">
          {/* 1. Clinical Demographics 4-Tile Grid */}
          <div className="profile-sub-block">
            <h4 className="profile-block-heading">
              <span>1. Baseline Demographics</span>
            </h4>
            <div className="profile-bento-grid">
              <div className="bento-tile">
                <div className="bento-tile-icon blue">
                  <Calendar size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Date of Birth</span>
                  <div id="p_dob" className="bento-tile-val">
                    {patientForm.date_of_birth ? (
                      new Date(patientForm.date_of_birth).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    ) : (
                      <span className="unprovided">Not provided</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon green">
                  <User size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Gender</span>
                  <div id="p_gender" className="bento-tile-val">
                    {patientForm.gender || 'Male'}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon rose">
                  <Droplet size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Blood Group</span>
                  <div id="p_blood" className="bento-tile-val">
                    {patientForm.blood_type ? (
                      <span className="blood-group-pill">{patientForm.blood_type}</span>
                    ) : (
                      <span className="unprovided">Not provided</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon amber">
                  <MapPin size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">City / Region</span>
                  <div id="p_city" className="bento-tile-val">
                    {patientForm.city || <span className="unprovided">Not provided</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Epilepsy Diagnosis & Clinical Classification Card */}
          <div className="profile-sub-block">
            <h4 className="profile-block-heading">
              <span>2. Epilepsy Classification &amp; Clinical Diagnosis</span>
            </h4>
            <div className="diagnosis-highlight-card">
              <div className="diagnosis-icon-wrap">
                <Stethoscope size={22} />
              </div>
              <div className="diagnosis-content">
                <span className="diagnosis-label">Primary Neurological Diagnosis</span>
                <div id="p_diag" className="diagnosis-value">
                  {patientForm.primary_diagnosis || (
                    <span className="unprovided">No formal epilepsy diagnosis entered yet</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Emergency Crisis Contact (SOS Dispatch) */}
          <div className="profile-sub-block">
            <div className="emergency-dossier-card">
              <div className="emergency-card-header">
                <div className="emergency-header-title">
                  <ShieldAlert size={18} />
                  <h4>3. Designated Emergency Crisis Contact (SOS Auto-Relay)</h4>
                </div>
                <span className="emergency-ready-pill">Crisis Relay Active</span>
              </div>

              <div className="emergency-grid">
                <div className="emergency-stat-item">
                  <span className="stat-label">Contact Name</span>
                  <div id="p_em_name" className="stat-value">
                    {patientForm.emergency_contact_name || <span className="unprovided">Not provided</span>}
                  </div>
                </div>

                <div className="emergency-stat-item">
                  <span className="stat-label">Relationship</span>
                  <div id="p_em_rel" className="stat-value">
                    {patientForm.emergency_contact_relation || <span className="unprovided">Not provided</span>}
                  </div>
                </div>

                <div className="emergency-stat-item">
                  <span className="stat-label">Emergency Phone</span>
                  <div id="p_em_phone" className="stat-value phone">
                    <PhoneCall size={14} />
                    <span>{patientForm.emergency_contact_phone || 'Not provided'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Known Seizure Triggers */}
          <div className="profile-sub-block">
            <h4 className="profile-block-heading">
              <span>4. Known Seizure Triggers &amp; Sensitivities</span>
            </h4>
            <div id="p_triggers" className="triggers-chips-wrap">
              {patientForm.known_triggers && patientForm.known_triggers.length > 0 ? (
                patientForm.known_triggers.map((trig) => (
                  <span key={trig} className="trigger-pill-item">
                    <Zap size={13} />
                    <span>{trig}</span>
                  </span>
                ))
              ) : (
                <div className="no-triggers-notice">
                  <Zap size={15} />
                  <span>No seizure triggers logged. Record environmental triggers to assist AI risk prediction.</span>
                </div>
              )}
            </div>
          </div>

          {/* 5. Timezone & Additional Notes */}
          <div className="profile-sub-block">
            <div className="notes-timezone-grid">
              <div className="note-card">
                <div className="note-card-header">
                  <Clock size={15} />
                  <span>Preferred Timezone</span>
                </div>
                <div className="note-card-body">
                  <strong>{patientForm.timezone || detectedTz}</strong>
                </div>
              </div>

              <div className="note-card">
                <div className="note-card-header">
                  <FileText size={15} />
                  <span>Additional Clinical Notes</span>
                </div>
                <div className="note-card-body">
                  {patientForm.notes ? (
                    <p className="clinical-notes-text">{patientForm.notes}</p>
                  ) : (
                    <span className="unprovided">No supplementary notes provided.</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── Bottom Edit Action Footer ── */}
          <div className="profile-card-footer">
            <button
              type="button"
              className="btn btn-primary btn-md"
              onClick={() => setIsEditing(true)}
            >
              <Edit3 size={15} />
              <span>Edit Medical Profile</span>
            </button>
          </div>
        </div>
      ) : (
        /* ══════════════════════════════════════════════════
           EDITABLE FORM VIEW
           ══════════════════════════════════════════════════ */
        <form onSubmit={handlePatientSubmit} className="profile-form-body">
          {/* 1. Demographics Inputs */}
          <div className="form-sub-section">
            <h4 className="form-section-title">1. Baseline Demographics</h4>
            <div className="form-grid-4">
              <Input
                id="p_dob"
                type="date"
                label="Date of Birth"
                required
                value={patientForm.date_of_birth || ''}
                error={errors.date_of_birth}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm((p) => ({ ...p, date_of_birth: val }));
                  setErrors((prev) => ({ ...prev, date_of_birth: validateField('date_of_birth', val) }));
                }}
              />
              <Select
                id="p_gender"
                label="Gender"
                value={patientForm.gender || 'Male'}
                onChange={(val) => setPatientForm((p) => ({ ...p, gender: val as any }))}
                options={[
                  { value: 'Male', label: 'Male' },
                  { value: 'Female', label: 'Female' },
                  { value: 'Other', label: 'Other' },
                  { value: 'Prefer not to say', label: 'Prefer not to say' },
                ]}
              />
              <Input
                id="p_blood"
                label="Blood Group"
                placeholder="e.g. O+, A+, B+, AB-"
                value={patientForm.blood_type || ''}
                error={errors.blood_type}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/^0/, 'O');
                  setPatientForm((p) => ({ ...p, blood_type: val }));
                  setErrors((prev) => ({ ...prev, blood_type: validateField('blood_type', val) }));
                }}
              />
              <Input
                id="p_city"
                label="City / Region"
                placeholder="e.g. Attock, Pakistan"
                value={patientForm.city || ''}
                onChange={(e) => setPatientForm((p) => ({ ...p, city: e.target.value }))}
              />
            </div>
          </div>

          {/* 2. Diagnosis Input */}
          <div className="form-sub-section">
            <h4 className="form-section-title">2. Epilepsy Classification &amp; Diagnosis</h4>
            <Input
              id="p_diag"
              label="Primary Neurological Diagnosis / Epilepsy Type"
              placeholder="e.g. Generalized Tonic-Clonic Epilepsy, Temporal Lobe Epilepsy"
              value={patientForm.primary_diagnosis || ''}
              onChange={(e) => setPatientForm((p) => ({ ...p, primary_diagnosis: e.target.value }))}
            />
          </div>

          {/* 3. Emergency Contact Inputs */}
          <div className="form-sub-section">
            <h4 className="form-section-title">3. Emergency Crisis Contact (SOS Auto-Relay)</h4>
            <div className="form-grid-3">
              <Input
                id="p_em_name"
                label="Emergency Contact Name"
                placeholder="e.g. Sarah Khan"
                value={patientForm.emergency_contact_name || ''}
                onChange={(e) => setPatientForm((p) => ({ ...p, emergency_contact_name: e.target.value }))}
              />
              <Input
                id="p_em_rel"
                label="Relationship"
                placeholder="e.g. Mother, Spouse, Guardian"
                value={patientForm.emergency_contact_relation || ''}
                onChange={(e) => setPatientForm((p) => ({ ...p, emergency_contact_relation: e.target.value }))}
              />
              <Input
                id="p_em_phone"
                type="tel"
                label="Emergency Phone Number"
                placeholder="e.g. +923001234567"
                value={patientForm.emergency_contact_phone || ''}
                error={errors.emergency_contact_phone}
                onChange={(e) => {
                  const val = e.target.value;
                  setPatientForm((p) => ({ ...p, emergency_contact_phone: val }));
                  setErrors((prev) => ({
                    ...prev,
                    emergency_contact_phone: validateField('emergency_contact_phone', val),
                  }));
                }}
              />
            </div>
          </div>

          {/* 4. Triggers Selection */}
          <div className="form-sub-section">
            <h4 className="form-section-title">4. Seizure Triggers</h4>
            <div className="triggers-selection-grid">
              {COMMON_EPILEPSY_TRIGGERS.map((trig) => {
                const isSelected = patientForm.known_triggers?.includes(trig);
                return (
                  <button
                    key={trig}
                    type="button"
                    className={`trigger-toggle-btn ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleTrigger(trig)}
                  >
                    {isSelected ? <CheckCircle2 size={13} /> : <Plus size={13} />}
                    <span>{trig}</span>
                  </button>
                );
              })}
            </div>

            <div className="custom-trigger-input-wrap">
              <Input
                id="custom_trigger"
                label="Add Custom Trigger"
                placeholder="e.g. Extreme dehydration"
                value={customTriggerInput}
                onChange={(e) => setCustomTriggerInput(e.target.value)}
                onKeyDown={addCustomTrigger}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ marginTop: '22px' }}
                onClick={addCustomTrigger}
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* 5. Timezone & Notes */}
          <div className="form-sub-section">
            <h4 className="form-section-title">5. Timezone &amp; Additional Notes</h4>
            <div className="form-grid-2">
              <Select
                id="p_timezone"
                label="Timezone for Telemetry & Dosing Schedules"
                value={patientForm.timezone || detectedTz}
                options={allTimezoneOptions}
                onChange={(val) => setPatientForm((p) => ({ ...p, timezone: val }))}
              />
              <Input
                id="p_notes"
                label="Additional Clinical Notes"
                placeholder="e.g. Doctor recommends resting 15 mins after waking"
                value={patientForm.notes || ''}
                onChange={(e) => setPatientForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>
          </div>

          {/* ── Form Actions Footer ── */}
          <div className="profile-card-footer">
            <button
              type="button"
              className="btn btn-outline btn-md"
              onClick={handleCancel}
              disabled={updatePatientMutation.isPending}
            >
              <X size={15} />
              <span>Cancel</span>
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-md"
              disabled={updatePatientMutation.isPending}
            >
              {updatePatientMutation.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )}
              <span>Save Medical Profile</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
