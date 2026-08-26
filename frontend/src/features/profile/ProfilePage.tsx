import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User as UserIcon,
  UserCheck,
  Activity,
  Stethoscope,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react';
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
   Segmented Neomorphic Navigation for Enhanced Focus
   ──────────────────────────────────────────────────── */

type ProfileTab = 'account' | 'clinical' | 'security';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileTab>('account');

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
        setActiveTab('account');
        setIsEditingBio(true);
      } else {
        setActiveTab('clinical');
        if (user?.role === 'PATIENT') setIsEditingPatient(true);
        else if (user?.role === 'DOCTOR') setIsEditingDoctor(true);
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
            <h1>Account &amp; Clinical Profile</h1>
            <p>Manage your identity, clinical dossier, and account security preferences.</p>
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

      {/* ── Neomorphic 3-Tab Navigation Bar ── */}
      <div className="profile-nav-tabs-container">
        <div className="profile-nav-tabs" role="tablist" aria-label="Profile Sections">
          {/* TAB 1: Account Bio */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'account'}
            className={`profile-nav-tab-btn ${activeTab === 'account' ? 'active' : ''}`}
            onClick={() => setActiveTab('account')}
          >
            <div className="profile-nav-tab-icon">
              <UserCheck size={18} />
            </div>
            <div className="profile-nav-tab-text">
              <span className="profile-nav-tab-title">Account Bio &amp; Verification</span>
              <span className="profile-nav-tab-sub">Identity &amp; Account Media</span>
            </div>
          </button>

          {/* TAB 2: Clinical Dossier / Role Specific */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'clinical'}
            className={`profile-nav-tab-btn ${activeTab === 'clinical' ? 'active' : ''}`}
            onClick={() => setActiveTab('clinical')}
          >
            <div className="profile-nav-tab-icon">
              {user?.role === 'DOCTOR' ? (
                <Stethoscope size={18} />
              ) : user?.role === 'CARETAKER' ? (
                <HeartHandshake size={18} />
              ) : (
                <Activity size={18} />
              )}
            </div>
            <div className="profile-nav-tab-text">
              <span className="profile-nav-tab-title">
                {user?.role === 'DOCTOR'
                  ? 'Clinical License & Practice'
                  : user?.role === 'CARETAKER'
                  ? 'Caregiver Information'
                  : 'Medical & Seizure Profile'}
              </span>
              <span className="profile-nav-tab-sub">
                {user?.role === 'DOCTOR'
                  ? 'PMDC & Hospital Dossier'
                  : user?.role === 'CARETAKER'
                  ? 'Assigned Patient Relations'
                  : 'Demographics, Diagnosis & SOS'}
              </span>
            </div>
          </button>

          {/* TAB 3: Security & Credentials */}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'security'}
            className={`profile-nav-tab-btn ${activeTab === 'security' ? 'active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <div className="profile-nav-tab-icon">
              <ShieldCheck size={18} />
            </div>
            <div className="profile-nav-tab-text">
              <span className="profile-nav-tab-title">Security &amp; Password</span>
              <span className="profile-nav-tab-sub">Credentials &amp; Protection</span>
            </div>
          </button>
        </div>
      </div>

      {/* ── Active Profile View Container with Smooth Transition ── */}
      <AnimatePresence mode="wait">
        {activeTab === 'account' && (
          <motion.div
            key="tab-account"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <AccountCard
              user={user}
              setUser={setUser}
              isEditing={isEditingBio}
              setIsEditing={setIsEditingBio}
              onOpenPhotoViewer={handleOpenPhotoViewer}
              onDirtyChange={setIsBioDirty}
            />
          </motion.div>
        )}

        {activeTab === 'clinical' && (
          <motion.div
            key="tab-clinical"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {user?.role === 'PATIENT' && (
              <PatientProfileCard
                initialProfile={patientProfile}
                isEditing={isEditingPatient}
                setIsEditing={setIsEditingPatient}
                onDirtyChange={setIsPatientDirty}
              />
            )}

            {user?.role === 'DOCTOR' && (
              <DoctorProfileCard
                initialProfile={doctorProfile}
                isEditing={isEditingDoctor}
                setIsEditing={setIsEditingDoctor}
                onDirtyChange={setIsDoctorDirty}
              />
            )}

            {user?.role === 'CARETAKER' && (
              <CaretakerProfileCard
                initialProfile={caretakerProfile}
                onDirtyChange={setIsCaretakerDirty}
              />
            )}
          </motion.div>
        )}

        {activeTab === 'security' && (
          <motion.div
            key="tab-security"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <PasswordSecurityCard onDirtyChange={setIsPasswordDirty} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
