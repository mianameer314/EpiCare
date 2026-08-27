import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Mail,
  Phone,
  Camera,
  Edit3,
  X,
  Loader2,
  Save,
} from 'lucide-react';
import type { User } from '../../../types/auth';
import { Input } from '../../../components/ui/Input';
import { apiClient } from '../../../api/client';
import { authApi } from '../../../api/auth';
import { usersApi } from '../../../api/users';
import { useToast } from '../../../providers/ToastProvider';
import { validateField, parseBackendError, type ValidationErrors } from '../utils/validation';

interface AccountCardProps {
  user: User | null;
  setUser: (user: User) => void;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  onOpenPhotoViewer: (photoUrl: string) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function AccountCard({
  user,
  setUser,
  isEditing,
  setIsEditing,
  onOpenPhotoViewer,
  onDirtyChange,
}: AccountCardProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [bioForm, setBioForm] = useState({
    full_name: user?.full_name || '',
    phone_number: user?.phone_number || '',
  });
  const [bioError, setBioError] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});

  // Media URLs & files
  const [sharedPhotoPreviewUrl, setSharedPhotoPreviewUrl] = useState<string | null>(null);
  const [doctorAccountPhotoPreviewUrl, setDoctorAccountPhotoPreviewUrl] = useState<string | null>(null);
  const [pendingSharedPhotoPreviewUrl, setPendingSharedPhotoPreviewUrl] = useState<string | null>(null);
  const [pendingSharedPhotoFile, setPendingSharedPhotoFile] = useState<File | null>(null);
  const [removePendingSharedPhoto, setRemovePendingSharedPhoto] = useState(false);
  const [sharedPhotoError, setSharedPhotoError] = useState('');

  // Sync bioForm with user prop
  useEffect(() => {
    if (user) {
      setBioForm({
        full_name: user.full_name || '',
        phone_number: user.phone_number || '',
      });
    }
  }, [user]);

  // Fetch shared profile photo blob
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const hasPhoto = Boolean(
      user?.profile_photo_available ||
      user?.profile_photo_url ||
      user?.profile_photo_path
    );
    if (!hasPhoto) {
      setSharedPhotoPreviewUrl(null);
      return;
    }
    apiClient.getBlob('/users/me/profile-photo').then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setSharedPhotoPreviewUrl(objectUrl);
    }).catch(() => {
      if (active) setSharedPhotoPreviewUrl(null);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.profile_photo_available, user?.profile_photo_url, user?.profile_photo_path]);

  // Fetch doctor profile photo blob (if legacy doctor photo)
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (user?.role !== 'DOCTOR') {
      setDoctorAccountPhotoPreviewUrl(null);
      return;
    }
    apiClient.getBlob('/users/me/doctor-profile/photo').then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setDoctorAccountPhotoPreviewUrl(objectUrl);
    }).catch(() => {
      if (active) setDoctorAccountPhotoPreviewUrl(null);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.role]);

  const stageSharedProfilePhoto = (file: File) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setSharedPhotoError('Profile photo must be JPG, PNG, or WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSharedPhotoError('Profile photo must be smaller than 5 MB.');
      return;
    }
    setSharedPhotoError('');
    if (pendingSharedPhotoPreviewUrl) URL.revokeObjectURL(pendingSharedPhotoPreviewUrl);
    setPendingSharedPhotoPreviewUrl(URL.createObjectURL(file));
    setPendingSharedPhotoFile(file);
    setRemovePendingSharedPhoto(false);
  };

  const updateBioMutation = useMutation({
    mutationFn: async (payload: {
      data: { full_name?: string; phone_number?: string | null };
      photo?: File | null;
      removePhoto?: boolean;
      removeLegacyDoctorPhoto?: boolean;
    }) => {
      let nextUser = await authApi.updateProfile(payload.data);
      if (payload.removePhoto) {
        await authApi.removeProfilePhoto();
        nextUser = await authApi.getMe();
      }
      if (payload.photo) nextUser = await authApi.uploadProfilePhoto(payload.photo);
      if (payload.removeLegacyDoctorPhoto) await usersApi.removeDoctorPhoto();
      return nextUser;
    },
    onSuccess: (nextUser) => {
      setUser(nextUser);
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['profile', 'doctor'] });
      if (pendingSharedPhotoPreviewUrl) URL.revokeObjectURL(pendingSharedPhotoPreviewUrl);
      setPendingSharedPhotoPreviewUrl(null);
      setPendingSharedPhotoFile(null);
      setRemovePendingSharedPhoto(false);
      setSharedPhotoError('');
      setErrors({});
      setBioError('');
      toast.success('Account profile and photo updated successfully!');
      setIsEditing(false);
    },
    onError: (err: any) => {
      const { fieldErrors, generalError } = parseBackendError(err);
      setErrors(fieldErrors);
      setBioError(generalError);
    },
  });

  const isBioDirty = useMemo(() => {
    if (!user) return false;
    return (
      (bioForm.full_name || '').trim() !== (user.full_name || '').trim() ||
      (bioForm.phone_number || '').trim() !== (user.phone_number || '').trim() ||
      Boolean(pendingSharedPhotoFile) ||
      removePendingSharedPhoto
    );
  }, [user, bioForm, pendingSharedPhotoFile, removePendingSharedPhoto]);

  useEffect(() => {
    onDirtyChange?.(isBioDirty);
  }, [isBioDirty, onDirtyChange]);

  const handleBioSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBioError('');
    setSharedPhotoError('');

    const formErrors: ValidationErrors = {
      full_name: validateField('full_name', bioForm.full_name),
      phone_number: validateField('phone_number', bioForm.phone_number),
    };

    const activeErrors = Object.entries(formErrors).filter(([_, msg]) => !!msg);
    if (activeErrors.length > 0) {
      setErrors(formErrors);
      setBioError('Please correct the highlighted fields with red warnings below.');
      return;
    }

    setErrors({});
    const hasPhoto = Boolean(
      user?.profile_photo_available ||
      user?.profile_photo_url ||
      user?.profile_photo_path
    );
    updateBioMutation.mutate({
      data: {
        full_name: bioForm.full_name.trim(),
        phone_number: bioForm.phone_number.trim() || null,
      },
      photo: pendingSharedPhotoFile,
      removePhoto: removePendingSharedPhoto && !pendingSharedPhotoFile && hasPhoto,
      removeLegacyDoctorPhoto: removePendingSharedPhoto && !pendingSharedPhotoFile && user?.role === 'DOCTOR' && !hasPhoto && Boolean(doctorAccountPhotoPreviewUrl),
    });
  };

  const accountPhotoUrl = pendingSharedPhotoPreviewUrl || sharedPhotoPreviewUrl || doctorAccountPhotoPreviewUrl;

  const handleCancel = () => {
    setBioForm({
      full_name: user?.full_name || '',
      phone_number: user?.phone_number || '',
    });
    setPendingSharedPhotoFile(null);
    if (pendingSharedPhotoPreviewUrl) URL.revokeObjectURL(pendingSharedPhotoPreviewUrl);
    setPendingSharedPhotoPreviewUrl(null);
    setRemovePendingSharedPhoto(false);
    setIsEditing(false);
    setBioError('');
    setSharedPhotoError('');
    setErrors({});
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="profile-section-title-wrap">
          <div className="profile-section-icon-aura green">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h3 className="profile-section-title">Account Bio &amp; Verification</h3>
            <p className="profile-section-subtitle">
              Manage personal identity, verified credentials, and high-resolution account media.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <span
            className="glass-badge"
            style={{
              color: user?.is_email_verified ? '#15803d' : '#b45309',
              background: user?.is_email_verified ? '#dcfce7' : '#fef3c7',
              fontSize: '11px',
              fontWeight: 700,
            }}
          >
            {user?.is_email_verified ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
            <span>{user?.is_email_verified ? 'Email Verified' : 'Unverified Email'}</span>
          </span>
        </div>
      </div>

      {bioError && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{bioError}</span>
        </div>
      )}

      {!isEditing ? (
        <div className="profile-view-body">
          {/* Avatar Showcase & Identity Bar */}
          <div className="account-showcase-bar">
            <button
              type="button"
              className="account-photo-summary-avatar"
              aria-label="Open or change account photo"
              onClick={() => {
                if (accountPhotoUrl) {
                  onOpenPhotoViewer(accountPhotoUrl);
                } else {
                  setBioForm({ full_name: user?.full_name || '', phone_number: user?.phone_number || '' });
                  setIsEditing(true);
                }
              }}
            >
              {accountPhotoUrl ? (
                <img src={accountPhotoUrl} alt="Account profile" />
              ) : (
                (user?.full_name || 'U').charAt(0).toUpperCase()
              )}
            </button>

            <div className="account-showcase-info">
              <h3 className="account-showcase-name">{user?.full_name || 'EpiCare User'}</h3>
              <p className="account-showcase-role">
                <span className="platform-role-pill">{user?.role}</span>
                <span>·</span>
                <span className="account-photo-hint">
                  {accountPhotoUrl ? 'Click avatar to view full resolution' : 'No photo uploaded'}
                </span>
              </p>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                setBioForm({ full_name: user?.full_name || '', phone_number: user?.phone_number || '' });
                setIsEditing(true);
              }}
            >
              <Camera size={13} />
              <span>{accountPhotoUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
          </div>

          {/* 4 Bento Stat Tiles */}
          <div className="profile-sub-block">
            <h4 className="profile-block-heading">
              <span>Account Credentials</span>
            </h4>
            <div className="profile-bento-grid">
              <div className="bento-tile">
                <div className="bento-tile-icon green">
                  <ShieldCheck size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Legal Name</span>
                  <div id="acc_name" className="bento-tile-val">
                    {user?.full_name || 'Not provided'}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon blue">
                  <Mail size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Email Address</span>
                  <div className="bento-tile-val">
                    {user?.email}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon amber">
                  <Phone size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Contact Phone</span>
                  <div id="acc_phone" className="bento-tile-val">
                    {user?.phone_number || <span className="unprovided">Not provided</span>}
                  </div>
                </div>
              </div>

              <div className="bento-tile">
                <div className="bento-tile-icon teal">
                  <ShieldCheck size={16} />
                </div>
                <div className="bento-tile-content">
                  <span className="bento-tile-label">Platform Role</span>
                  <div className="bento-tile-val">
                    <span className="role-tag-badge">{user?.role}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="profile-card-footer">
            <button
              type="button"
              className="btn btn-primary btn-md"
              onClick={() => {
                setBioForm({
                  full_name: user?.full_name || '',
                  phone_number: user?.phone_number || '',
                });
                setIsEditing(true);
              }}
            >
              <Edit3 size={15} />
              <span>Edit Account Details</span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleBioSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
            <Input
              id="acc_edit_name"
              label="Full Legal Name"
              required
              placeholder="e.g. Aashan Khan"
              value={bioForm.full_name}
              error={errors.full_name}
              onChange={(e) => {
                const val = e.target.value;
                setBioForm(p => ({ ...p, full_name: val }));
                setErrors(prev => ({ ...prev, full_name: validateField('full_name', val) }));
              }}
            />
            <Input
              id="acc_edit_email"
              label="Email Address"
              disabled
              value={user?.email || ''}
            />
            <Input
              id="acc_edit_phone"
              label="Contact Phone Number"
              placeholder="e.g. 03001234567 or +923001234567"
              value={bioForm.phone_number}
              error={errors.phone_number}
              onChange={(e) => {
                const val = e.target.value;
                setBioForm(p => ({ ...p, phone_number: val }));
                setErrors(prev => ({ ...prev, phone_number: validateField('phone_number', val) }));
              }}
            />
            <Input
              id="acc_edit_role"
              label="Platform Role"
              disabled
              value={user?.role ? user.role.charAt(0) + user.role.slice(1).toLowerCase() : 'Patient'}
            />
          </div>

          <div id="acc_photo" className="shared-profile-photo-editor">
            <div className="shared-profile-photo-preview-column">
              <div className="shared-profile-photo-preview">
                {removePendingSharedPhoto ? (
                  <div className="shared-profile-photo-placeholder">{(user?.full_name || 'U').charAt(0).toUpperCase()}</div>
                ) : accountPhotoUrl ? (
                  <img src={accountPhotoUrl || ''} alt="Profile preview" />
                ) : (
                  <div className="shared-profile-photo-placeholder">{(user?.full_name || 'U').charAt(0).toUpperCase()}</div>
                )}
              </div>
            </div>
            <div className="shared-profile-photo-actions">
              <div className="profile-field-label">Account photo</div>
              <div className="profile-muted-value">
                {pendingSharedPhotoFile
                  ? `Selected: ${pendingSharedPhotoFile.name} (Click "Save Account Details" below to apply)`
                  : 'JPG, PNG, or WEBP up to 5 MB. Changes save with this account form.'}
              </div>
              <div className="shared-profile-photo-buttons">
                <label className="btn btn-outline btn-sm" htmlFor="shared-profile-photo-upload">
                  <Camera size={13} /> {pendingSharedPhotoFile ? 'Choose Different Photo' : accountPhotoUrl ? 'Change Photo' : 'Choose Photo'}
                </label>
                <input
                  id="shared-profile-photo-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) stageSharedProfilePhoto(file);
                    event.currentTarget.value = '';
                  }}
                />
                {(pendingSharedPhotoFile || user?.profile_photo_available || user?.profile_photo_url || user?.profile_photo_path || (user?.role === 'DOCTOR' && doctorAccountPhotoPreviewUrl)) && !removePendingSharedPhoto && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setPendingSharedPhotoFile(null);
                      if (pendingSharedPhotoPreviewUrl) URL.revokeObjectURL(pendingSharedPhotoPreviewUrl);
                      setPendingSharedPhotoPreviewUrl(null);
                      setRemovePendingSharedPhoto(Boolean(user?.profile_photo_available || user?.profile_photo_url || user?.profile_photo_path || doctorAccountPhotoPreviewUrl));
                      setSharedPhotoError('');
                    }}
                  >
                    <X size={13} /> Remove
                  </button>
                )}
                {removePendingSharedPhoto && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemovePendingSharedPhoto(false)}>
                    Undo remove
                  </button>
                )}
              </div>
              {sharedPhotoError && <div className="profile-range-error" style={{ color: 'var(--color-error)', fontSize: 'var(--text-xs)', marginTop: '4px' }}>{sharedPhotoError}</div>}
            </div>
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
              disabled={updateBioMutation.isPending || !isBioDirty || !bioForm.full_name.trim()}
              style={{
                opacity: (!isBioDirty || !bioForm.full_name.trim()) && !updateBioMutation.isPending ? 0.5 : 1,
                cursor: (!isBioDirty || !bioForm.full_name.trim()) && !updateBioMutation.isPending ? 'not-allowed' : 'pointer',
              }}
            >
              {updateBioMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>Save Account Details</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
