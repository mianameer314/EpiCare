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
      data: { full_name?: string; phone_number?: string };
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
      toast.success('Account profile and photo updated successfully!');
      setIsEditing(false);
    },
    onError: (err: any) => {
      setBioError(err?.response?.data?.detail || 'Failed to update account information');
      setSharedPhotoError(err?.message || 'Failed to save profile photo.');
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
    if (!bioForm.full_name.trim()) {
      setBioError('Full legal name is required');
      return;
    }
    const hasPhoto = Boolean(
      user?.profile_photo_available ||
      user?.profile_photo_url ||
      user?.profile_photo_path
    );
    updateBioMutation.mutate({
      data: {
        full_name: bioForm.full_name.trim(),
        phone_number: (bioForm.phone_number.trim() || null) as any,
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
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <ShieldCheck size={18} style={{ color: 'var(--color-primary)' }} />
          <h3>Account Bio & Verification</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <span
            className="glass-badge"
            style={{
              color: user?.is_email_verified ? 'var(--color-success)' : 'var(--color-warning)',
              fontSize: '11px',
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
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Full Legal Name</div>
              <div id="acc_name" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{user?.full_name}</div>
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Email Address</div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Mail size={14} style={{ color: 'var(--color-primary)' }} />
                <span>{user?.email}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Contact Phone Number</div>
              <div id="acc_phone" style={{ fontWeight: 600, fontSize: 'var(--text-sm)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Phone size={14} style={{ color: 'var(--color-primary)' }} />
                <span>{user?.phone_number || 'Not provided'}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Platform Role</div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                <span className="glass-badge" style={{ fontSize: '11px', textTransform: 'capitalize' }}>
                  {user?.role.toLowerCase()}
                </span>
              </div>
            </div>
          </div>

          <div id="acc_photo" className="account-photo-summary-row">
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
            <div className="account-photo-summary-copy">
              <div className="profile-field-label">Account photo</div>
              <div className="profile-muted-value">
                {accountPhotoUrl ? 'Click the image to view it full screen.' : 'No photo uploaded yet.'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setBioForm({ full_name: user?.full_name || '', phone_number: user?.phone_number || '' });
                setIsEditing(true);
              }}
            >
              <Camera size={13} /> {accountPhotoUrl ? 'Change photo' : 'Upload photo'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)', borderTop: '1px solid rgba(45, 90, 63, 0.08)', paddingTop: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setBioForm({
                  full_name: user?.full_name || '',
                  phone_number: user?.phone_number || '',
                });
                setIsEditing(true);
              }}
            >
              <Edit3 size={13} />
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
              onChange={(e) => setBioForm(p => ({ ...p, full_name: e.target.value }))}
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
              placeholder="e.g. +923001234567"
              value={bioForm.phone_number}
              onChange={(e) => setBioForm(p => ({ ...p, phone_number: e.target.value }))}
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
