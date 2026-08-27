import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Stethoscope,
  AlertCircle,
  FileText,
  Edit3,
  Upload,
  X,
  Loader2,
  Save,
} from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { apiClient } from '../../../api/client';
import { usersApi, type DoctorProfileData } from '../../../api/users';
import { useToast } from '../../../providers/ToastProvider';
import {
  DOCTOR_DAY_OPTIONS,
  DOCTOR_TIME_OPTIONS,
  DOCTOR_CONSULTATION_OPTIONS,
} from '../utils/constants';
import { validateField, parseBackendError, type ValidationErrors } from '../utils/validation';
import { isDoctorDirtyCheck } from '../utils/profileUtils';
import { NeumorphicMultiSelect, NeumorphicRangeSelect } from './NeumorphicSelects';

interface DoctorProfileCardProps {
  initialProfile?: DoctorProfileData | null;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function DoctorProfileCard({
  initialProfile,
  isEditing,
  setIsEditing,
  onDirtyChange,
}: DoctorProfileCardProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [doctorForm, setDoctorForm] = useState<DoctorProfileData>({
    pmdc_number: '',
    specialty: 'Neurologist',
    gender: undefined,
    hospital_affiliation: '',
    license_image_url: '',
    pmdc_certificate_name: '',
    years_of_experience: undefined,
    consultation_fee: '',
    available_days: [],
    available_day_start: '',
    available_day_end: '',
    available_times: [],
    available_time_start: '',
    available_time_end: '',
    languages_spoken: [],
    bio: '',
    consultation_types: [],
  });

  const [certificatePreviewUrl, setCertificatePreviewUrl] = useState<string | null>(null);
  const [pendingCertificateFile, setPendingCertificateFile] = useState<File | null>(null);
  const [removePendingCertificate, setRemovePendingCertificate] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});

  // Sync initial data from query
  useEffect(() => {
    if (initialProfile) {
      setDoctorForm((prev) => ({
        ...prev,
        ...initialProfile,
        available_day_start: initialProfile.available_day_start || initialProfile.available_days?.[0] || '',
        available_day_end: initialProfile.available_day_end || initialProfile.available_days?.[initialProfile.available_days.length - 1] || '',
        available_time_start: initialProfile.available_time_start || initialProfile.available_times?.[0] || '',
        available_time_end: initialProfile.available_time_end || initialProfile.available_times?.[initialProfile.available_times.length - 1] || '',
      }));
    }
  }, [initialProfile]);

  const isDoctorDirty = useMemo(() => {
    return isDoctorDirtyCheck(
      initialProfile,
      doctorForm,
      pendingCertificateFile,
      removePendingCertificate
    );
  }, [initialProfile, doctorForm, pendingCertificateFile, removePendingCertificate]);

  useEffect(() => {
    onDirtyChange?.(isDoctorDirty);
  }, [isDoctorDirty, onDirtyChange]);

  const saveDoctorMutation = useMutation({
    mutationFn: async (payload: {
      data: Partial<DoctorProfileData>;
      certificate?: File | null;
      removeCertificate?: boolean;
    }) => {
      let profile = await usersApi.updateDoctorProfile(payload.data);
      if (payload.removeCertificate) {
        await usersApi.removeDoctorCertificate();
        profile = await usersApi.getDoctorProfile();
      }
      if (payload.certificate) {
        profile = await usersApi.uploadDoctorCertificate(payload.certificate);
      }
      return profile;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile', 'doctor'], profile);
      queryClient.invalidateQueries({ queryKey: ['profile', 'doctor'] });
      setDoctorForm((prev) => ({ ...prev, ...profile }));
      setPendingCertificateFile(null);
      setRemovePendingCertificate(false);
      toast.success('Doctor profile and uploaded files saved successfully!');
      setProfileError('');
      setUploadError('');
      setErrors({});
      setIsEditing(false);
    },
    onError: (err: any) => {
      const { fieldErrors, generalError } = parseBackendError(err);
      setErrors(fieldErrors);
      setProfileError(generalError || err?.message || 'Unable to save the doctor profile and files.');
      setUploadError(err?.message || 'Unable to save the doctor profile and files.');
    },
  });

  const stageDoctorCertificate = (file: File) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setUploadError('Certificate must be PDF, JPG, PNG, or WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Certificate must be smaller than 10 MB.');
      return;
    }
    setUploadError('');
    setPendingCertificateFile(file);
    setRemovePendingCertificate(false);
  };

  const previewDoctorCertificate = async () => {
    setUploadError('');
    try {
      const blob = await apiClient.getBlob('/users/me/doctor-profile/pmdc-certificate');
      const url = URL.createObjectURL(blob);
      if (certificatePreviewUrl) URL.revokeObjectURL(certificatePreviewUrl);
      setCertificatePreviewUrl(url);
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to preview the uploaded certificate.');
    }
  };

  const handleDoctorSubmit = (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');

    const formErrors: ValidationErrors = {
      specialty: validateField('specialty', doctorForm.specialty || ''),
      hospital_affiliation: validateField('hospital_affiliation', doctorForm.hospital_affiliation || ''),
    };

    if (doctorForm.years_of_experience != null && (doctorForm.years_of_experience < 0 || doctorForm.years_of_experience > 80)) {
      setProfileError('Years of experience must be between 0 and 80.');
      return;
    }

    const dayStartIndex = DOCTOR_DAY_OPTIONS.findIndex((option) => option.value === doctorForm.available_day_start);
    const dayEndIndex = DOCTOR_DAY_OPTIONS.findIndex((option) => option.value === doctorForm.available_day_end);
    if ((doctorForm.available_day_start && !doctorForm.available_day_end) || (!doctorForm.available_day_start && doctorForm.available_day_end) || (dayStartIndex >= 0 && dayEndIndex >= 0 && dayEndIndex < dayStartIndex)) {
      setProfileError('Choose a valid available day range with the end day on or after the start day.');
      return;
    }

    const timeStartIndex = DOCTOR_TIME_OPTIONS.findIndex((option) => option.value === doctorForm.available_time_start);
    const timeEndIndex = DOCTOR_TIME_OPTIONS.findIndex((option) => option.value === doctorForm.available_time_end);
    if ((doctorForm.available_time_start && !doctorForm.available_time_end) || (!doctorForm.available_time_start && doctorForm.available_time_end) || (timeStartIndex >= 0 && timeEndIndex >= 0 && timeEndIndex < timeStartIndex)) {
      setProfileError('Choose a valid available time range with the end time after the start time.');
      return;
    }

    const activeErrors = Object.entries(formErrors).filter(([_, msg]) => !!msg);
    if (activeErrors.length > 0) {
      setErrors(formErrors);
      setProfileError('Please correct the highlighted fields with red warnings below.');
      return;
    }

    setErrors({});
    saveDoctorMutation.mutate({
      data: {
        specialty: doctorForm.specialty?.trim() || null,
        gender: doctorForm.gender || null,
        hospital_affiliation: doctorForm.hospital_affiliation?.trim() || null,
        years_of_experience: doctorForm.years_of_experience,
        consultation_fee: doctorForm.consultation_fee === '' ? null : doctorForm.consultation_fee,
        available_days: doctorForm.available_day_start && doctorForm.available_day_end ? [doctorForm.available_day_start, doctorForm.available_day_end] : [],
        available_day_start: doctorForm.available_day_start || null,
        available_day_end: doctorForm.available_day_end || null,
        available_times: doctorForm.available_time_start && doctorForm.available_time_end ? [doctorForm.available_time_start, doctorForm.available_time_end] : [],
        available_time_start: doctorForm.available_time_start || null,
        available_time_end: doctorForm.available_time_end || null,
        languages_spoken: doctorForm.languages_spoken || [],
        bio: doctorForm.bio?.trim() || null,
        consultation_types: doctorForm.consultation_types || [],
      },
      certificate: pendingCertificateFile,
      removeCertificate: removePendingCertificate && !pendingCertificateFile,
    });
  };

  const handleCancel = () => {
    if (initialProfile) {
      setDoctorForm((prev) => ({ ...prev, ...initialProfile }));
    }
    setPendingCertificateFile(null);
    setRemovePendingCertificate(false);
    setIsEditing(false);
    setProfileError('');
    setUploadError('');
    setErrors({});
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Stethoscope size={18} style={{ color: 'var(--color-primary)' }} />
          <h3>Physician Credentials & Affiliation</h3>
        </div>
        <span
          className="glass-badge"
          style={{
            color: initialProfile?.is_pmdc_verified ? 'var(--color-success)' : '#d97706',
          }}
        >
          {initialProfile?.is_pmdc_verified ? 'PMDC Verified' : 'PMDC Review Pending'}
        </span>
      </div>

      {(profileError || uploadError) && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{profileError || uploadError}</span>
        </div>
      )}

      {!isEditing ? (
        <div>
          <div className="doctor-summary-primary">
            <div>
              <div className="profile-field-label">PMDC License Number</div>
              <div className="profile-field-value">{initialProfile?.pmdc_number || 'PMDC-PENDING'}</div>
            </div>
            <div>
              <div className="profile-field-label">Clinical Specialty</div>
              <div className="profile-field-value">{initialProfile?.specialty || 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Gender</div>
              <div className="profile-field-value">{initialProfile?.gender || 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Hospital / Clinic Affiliation</div>
              <div className="profile-field-value">{initialProfile?.hospital_affiliation || 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Years of Experience</div>
              <div className="profile-field-value">{initialProfile?.years_of_experience ?? 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Consultation Fee</div>
              <div className="profile-field-value">{initialProfile?.consultation_fee ? `PKR ${initialProfile.consultation_fee}` : 'Not provided'}</div>
            </div>
          </div>

          <div className="doctor-summary-secondary">
            <div>
              <div className="profile-field-label">Languages Spoken</div>
              <div className="profile-field-value">{initialProfile?.languages_spoken?.join(', ') || 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Consultation Types</div>
              <div className="profile-field-value">{initialProfile?.consultation_types?.join(', ') || 'Not provided'}</div>
            </div>
            <div>
              <div className="profile-field-label">Available Days</div>
              <div className="profile-field-value">
                {initialProfile?.available_day_start && initialProfile?.available_day_end
                  ? `${initialProfile.available_day_start} – ${initialProfile.available_day_end}`
                  : initialProfile?.available_days?.join(' – ') || 'Not provided'}
              </div>
            </div>
            <div>
              <div className="profile-field-label">Available Times</div>
              <div className="profile-field-value">
                {initialProfile?.available_time_start && initialProfile?.available_time_end
                  ? `${initialProfile.available_time_start} – ${initialProfile.available_time_end}`
                  : initialProfile?.available_times?.join(' – ') || 'Not provided'}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 'var(--space-4)', padding: 'var(--space-3)', background: 'rgba(255,255,255,.46)', borderRadius: 'var(--radius-md)' }}>
            <div className="profile-field-label">Professional Bio</div>
            <div className="profile-field-value" style={{ whiteSpace: 'pre-wrap' }}>{initialProfile?.bio || 'No professional bio added yet.'}</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', marginTop: 'var(--space-4)', paddingTop: 'var(--space-4)', borderTop: '1px solid rgba(45,90,63,.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', minWidth: 0 }}>
              <FileText size={17} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
              <span style={{ fontSize: 'var(--text-sm)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {initialProfile?.pmdc_certificate_name || 'PMDC certificate not uploaded'}
              </span>
              {(initialProfile?.certificate_available || initialProfile?.pmdc_certificate_path || initialProfile?.license_image_url) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={previewDoctorCertificate}>
                  View / Download
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (initialProfile) setDoctorForm((prev) => ({ ...prev, ...initialProfile }));
                setPendingCertificateFile(null);
                setRemovePendingCertificate(false);
                setIsEditing(true);
                setUploadError('');
              }}
            >
              <Edit3 size={13} /> Edit Doctor Profile
            </button>
          </div>

          {certificatePreviewUrl && (
            <div className="profile-document-viewer">
              <div className="profile-media-viewer-header">
                <strong>PMDC certificate viewer</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <a className="btn btn-ghost btn-sm" href={certificatePreviewUrl} target="_blank" rel="noreferrer">
                    Open full viewer
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      URL.revokeObjectURL(certificatePreviewUrl);
                      setCertificatePreviewUrl(null);
                    }}
                  >
                    <X size={13} /> Close
                  </button>
                </div>
              </div>
              <iframe title="PMDC certificate preview" src={certificatePreviewUrl} className="profile-certificate-frame" />
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleDoctorSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="doctor-edit-grid">
            <Input id="doc_pmdc" label="PMDC License Number" disabled value={initialProfile?.pmdc_number || 'PMDC-PENDING'} />
            <Input
              id="doc_spec"
              label="Clinical Specialty"
              placeholder="e.g. Neurologist"
              value={doctorForm.specialty || ''}
              error={errors.specialty}
              onChange={(e) => {
                const val = e.target.value;
                setDoctorForm(p => ({ ...p, specialty: val }));
                setErrors(prev => ({ ...prev, specialty: validateField('specialty', val) }));
              }}
            />
            <Select
              id="doc_gender"
              label="Gender"
              value={doctorForm.gender || ''}
              onChange={(val) => setDoctorForm(p => ({ ...p, gender: val as DoctorProfileData['gender'] }))}
              options={[
                { value: 'Male', label: 'Male' },
                { value: 'Female', label: 'Female' },
                { value: 'Other', label: 'Other' },
                { value: 'Prefer not to say', label: 'Prefer not to say' },
              ]}
            />
            <Input
              id="doc_hosp"
              label="Hospital / Clinic Affiliation"
              placeholder="e.g. Shifa International Hospital, Islamabad"
              value={doctorForm.hospital_affiliation || ''}
              error={errors.hospital_affiliation}
              onChange={(e) => {
                const val = e.target.value;
                setDoctorForm(p => ({ ...p, hospital_affiliation: val }));
                setErrors(prev => ({ ...prev, hospital_affiliation: validateField('hospital_affiliation', val) }));
              }}
            />
            <Input
              id="doc_exp"
              label="Years of Experience"
              type="number"
              min="0"
              max="80"
              value={doctorForm.years_of_experience ?? ''}
              onChange={(e) => setDoctorForm(p => ({ ...p, years_of_experience: e.target.value === '' ? undefined : Number(e.target.value) }))}
            />
            <Input
              id="doc_fee"
              label="Consultation Fee (PKR)"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 3000"
              value={doctorForm.consultation_fee ?? ''}
              onChange={(e) => setDoctorForm(p => ({ ...p, consultation_fee: e.target.value }))}
            />
            <Input
              id="doc_languages"
              label="Languages Spoken"
              placeholder="Urdu, English, Punjabi"
              value={(doctorForm.languages_spoken || []).join(', ')}
              onChange={(e) => setDoctorForm(p => ({ ...p, languages_spoken: e.target.value.split(',').map(v => v.trim()).filter(Boolean) }))}
            />
            <NeumorphicRangeSelect
              id="doc_days"
              label="Available Days"
              startValue={doctorForm.available_day_start || undefined}
              endValue={doctorForm.available_day_end || undefined}
              options={DOCTOR_DAY_OPTIONS}
              startPlaceholder="Start day"
              endPlaceholder="End day"
              onChange={(startValue, endValue) => setDoctorForm(p => ({ ...p, available_day_start: startValue, available_day_end: endValue, available_days: startValue && endValue ? [startValue, endValue] : [] }))}
            />
            <NeumorphicRangeSelect
              id="doc_times"
              label="Available Times"
              startValue={doctorForm.available_time_start || undefined}
              endValue={doctorForm.available_time_end || undefined}
              options={DOCTOR_TIME_OPTIONS}
              startPlaceholder="Start time"
              endPlaceholder="End time"
              onChange={(startValue, endValue) => setDoctorForm(p => ({ ...p, available_time_start: startValue, available_time_end: endValue, available_times: startValue && endValue ? [startValue, endValue] : [] }))}
            />
            <NeumorphicMultiSelect
              id="doc_types"
              label="Consultation Types"
              placeholder="Select consultation types"
              values={doctorForm.consultation_types || []}
              options={DOCTOR_CONSULTATION_OPTIONS}
              onChange={(values) => setDoctorForm(p => ({ ...p, consultation_types: values }))}
            />
          </div>

          <Input
            id="doc_bio"
            label="Professional Bio"
            placeholder="Tell patients about your clinical experience and approach."
            value={doctorForm.bio || ''}
            onChange={(e) => setDoctorForm(p => ({ ...p, bio: e.target.value }))}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-4)' }}>
            <div id="doc_certificate" className="profile-upload-box">
              <div className="profile-field-label">PMDC Certificate</div>
              <p style={{ margin: '4px 0 10px', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Choose a replacement, remove the current certificate, then click Save.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <label className="btn btn-outline btn-sm" htmlFor="doctor-certificate-upload">
                  <Upload size={13} /> {pendingCertificateFile ? 'Replace Selected Certificate' : 'Choose Certificate'}
                </label>
                <input
                  id="doctor-certificate-upload"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) stageDoctorCertificate(file);
                    e.currentTarget.value = '';
                  }}
                />
                {(pendingCertificateFile || initialProfile?.certificate_available || initialProfile?.pmdc_certificate_path || initialProfile?.license_image_url) && !removePendingCertificate && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setPendingCertificateFile(null);
                      setRemovePendingCertificate(Boolean(initialProfile?.certificate_available || initialProfile?.pmdc_certificate_path || initialProfile?.license_image_url));
                      setUploadError('');
                    }}
                  >
                    <X size={13} /> Remove
                  </button>
                )}
                {removePendingCertificate && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemovePendingCertificate(false)}>
                    Undo remove
                  </button>
                )}
              </div>
              <span style={{ display: 'block', marginTop: 8, fontSize: 'var(--text-xs)', color: removePendingCertificate ? 'var(--color-error)' : 'var(--color-text-muted)' }}>
                {removePendingCertificate
                  ? 'Certificate will be deleted when you save.'
                  : pendingCertificateFile
                  ? `${pendingCertificateFile.name} — waiting for Save`
                  : initialProfile?.pmdc_certificate_name || 'No certificate selected'}
              </span>
              {(initialProfile?.certificate_available || initialProfile?.pmdc_certificate_path || initialProfile?.license_image_url) && !removePendingCertificate && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={previewDoctorCertificate}>
                  <FileText size={13} /> View current certificate
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCancel}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={saveDoctorMutation.isPending || !isDoctorDirty}
              style={{
                opacity: !isDoctorDirty && !saveDoctorMutation.isPending ? 0.5 : 1,
                cursor: !isDoctorDirty && !saveDoctorMutation.isPending ? 'not-allowed' : 'pointer',
              }}
            >
              {saveDoctorMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>Save Doctor Profile</span>
            </button>
          </div>

          {certificatePreviewUrl && (
            <div className="profile-document-viewer">
              <div className="profile-media-viewer-header">
                <strong>PMDC certificate viewer</strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    URL.revokeObjectURL(certificatePreviewUrl);
                    setCertificatePreviewUrl(null);
                  }}
                >
                  <X size={13} /> Close
                </button>
              </div>
              <iframe title="PMDC certificate preview" src={certificatePreviewUrl} className="profile-certificate-frame" />
            </div>
          )}
        </form>
      )}
    </div>
  );
}
