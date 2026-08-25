import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { User as UserIcon } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usersApi } from '../../api/users';
import { useUnsavedChanges } from '../../providers/UnsavedChangesProvider';

import { computeProfileCompletion, type MissingFieldItem } from './utils/profileUtils';
import { PhotoModalViewer } from './components/PhotoModalViewer';
import { ProfileCompletionCard } from './components/ProfileCompletionCard';
import { AccountCard } from './components/AccountCard';
import { PatientProfileCard } from './components/PatientProfileCard';
import { DoctorProfileCard } from './components/DoctorProfileCard';
import { CaretakerProfileCard } from './components/CaretakerProfileCard';
import { PasswordSecurityCard } from './components/PasswordSecurityCard';

import './ProfilePage.css';

/* ────────────────────────────────────────────────────
   Profile Management Page — Modular & High-Performance
   ──────────────────────────────────────────────────── */

export function ProfilePage() {
  const { user, setUser } = useAuth();

  // Modal Lightbox state
  const [photoViewerUrl, setPhotoViewerUrl] = useState<string | null>(null);
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);

  // Edit states for sections
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [isEditingPatient, setIsEditingPatient] = useState(false);
  const [isEditingDoctor, setIsEditingDoctor] = useState(false);

  // Dirty states from child cards
  const [isBioDirty, setIsBioDirty] = useState(false);
  const [isPatientDirty, setIsPatientDirty] = useState(false);
  const [isDoctorDirty, setIsDoctorDirty] = useState(false);
  const [isCaretakerDirty, setIsCaretakerDirty] = useState(false);
  const [isPasswordDirty, setIsPasswordDirty] = useState(false);

  // Queries for role-specific profile data
  const { data: patientProfile } = useQuery({
    queryKey: ['profile', 'patient'],
    queryFn: usersApi.getPatientProfile,
    enabled: user?.role === 'PATIENT',
  });

  const { data: doctorProfile } = useQuery({
    queryKey: ['profile', 'doctor'],
    queryFn: usersApi.getDoctorProfile,
    enabled: user?.role === 'DOCTOR',
  });

  const { data: caretakerProfile } = useQuery({
    queryKey: ['profile', 'caretaker'],
    queryFn: usersApi.getCaretakerProfile,
    enabled: user?.role === 'CARETAKER',
  });

  // Calculate profile completion metrics
  const completion = useMemo(() => {
    return computeProfileCompletion(
      user?.role,
      user,
      patientProfile,
      doctorProfile,
      caretakerProfile
    );
  }, [user, patientProfile, doctorProfile, caretakerProfile]);

  // Overall form dirty state for page leave warning
  const isFormDirty = useMemo(() => {
    const baseDirty = isBioDirty || isPasswordDirty;
    if (user?.role === 'PATIENT') return isPatientDirty || baseDirty;
    if (user?.role === 'DOCTOR') return isDoctorDirty || baseDirty;
    if (user?.role === 'CARETAKER') return isCaretakerDirty || baseDirty;
    return baseDirty;
  }, [user?.role, isPatientDirty, isDoctorDirty, isCaretakerDirty, isBioDirty, isPasswordDirty]);

  useUnsavedChanges(
    isFormDirty,
    'You have unsaved changes in your profile. Are you sure you want to leave without saving?'
  );

  const handleOpenPhotoViewer = useCallback((url: string) => {
    setPhotoViewerUrl(url);
    setIsPhotoViewerOpen(true);
  }, []);

  const handleClosePhotoViewer = useCallback(() => {
    setIsPhotoViewerOpen(false);
    setPhotoViewerUrl(null);
  }, []);

  const handleJumpToField = useCallback(
    (field: MissingFieldItem) => {
      if (field.category === 'account') {
        setIsEditingBio(true);
      } else if (user?.role === 'PATIENT') {
        setIsEditingPatient(true);
      } else if (user?.role === 'DOCTOR') {
        setIsEditingDoctor(true);
      }

      window.setTimeout(() => {
        const el = document.getElementById(field.id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const focusTarget = el.querySelector<HTMLElement>('input, textarea, button, select');
          focusTarget?.focus({ preventScroll: true });
        }
      }, 180);
    },
    [user?.role]
  );

  return (
    <div className="profile-page">
      {/* Lightbox photo viewer portal */}
      <PhotoModalViewer
        isOpen={isPhotoViewerOpen}
        photoUrl={photoViewerUrl}
        onClose={handleClosePhotoViewer}
        title="Profile photo"
      />

      {/* ── Page Header ── */}
      <div className="profile-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--color-primary-50)',
              color: 'var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UserIcon size={24} />
          </div>
          <div>
            <h1>Account & Clinical Profile</h1>
            <p>Manage your account credentials, security preferences, and role clinical details.</p>
          </div>
        </div>
      </div>

      {/* ── Profile Completion Progress Hero ── */}
      <ProfileCompletionCard
        percentage={completion.percentage}
        completedCount={completion.completedCount}
        totalCount={completion.totalCount}
        missingFields={completion.missingFields}
        onJumpToField={handleJumpToField}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
        {/* ── Account Bio & Verification Card ── */}
        <AccountCard
          user={user}
          setUser={setUser}
          isEditing={isEditingBio}
          setIsEditing={setIsEditingBio}
          onOpenPhotoViewer={handleOpenPhotoViewer}
          onDirtyChange={setIsBioDirty}
        />

        {/* ── Patient Medical & Seizure Profile Card ── */}
        {user?.role === 'PATIENT' && (
          <PatientProfileCard
            initialProfile={patientProfile}
            isEditing={isEditingPatient}
            setIsEditing={setIsEditingPatient}
            onDirtyChange={setIsPatientDirty}
          />
        )}

        {/* ── Doctor Credentials & Profile Card ── */}
        {user?.role === 'DOCTOR' && (
          <DoctorProfileCard
            initialProfile={doctorProfile}
            isEditing={isEditingDoctor}
            setIsEditing={setIsEditingDoctor}
            onDirtyChange={setIsDoctorDirty}
          />
        )}

        {/* ── Caretaker Emergency Information Card ── */}
        {user?.role === 'CARETAKER' && (
          <CaretakerProfileCard
            initialProfile={caretakerProfile}
            onDirtyChange={setIsCaretakerDirty}
          />
        )}

        {/* ── Security & Password Update Card ── */}
        <PasswordSecurityCard onDirtyChange={setIsPasswordDirty} />
      </div>
    </div>
  );
}
