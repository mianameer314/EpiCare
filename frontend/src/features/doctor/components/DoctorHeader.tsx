import React from 'react';
import {
  Stethoscope,
  CheckCircle2,
  ShieldAlert,
  Lock,
  Users,
  BrainCircuit,
  Clock,
  Pill,
} from 'lucide-react';
import type { User } from '../../../types/auth';

interface DoctorHeaderProps {
  user: User | null;
  isVerified: boolean;
  doctorProfile?: {
    pmdc_number?: string | null;
    specialty?: string | null;
    hospital_affiliation?: string | null;
  } | null;
  totalPatients: number;
  pendingRequestsCount: number;
  totalEEGsCount?: number;
  totalMedsCount?: number;
}

function formatDoctorName(name?: string | null): string {
  if (!name) return 'Specialist';
  const trimmed = name.trim();
  const stripped = trimmed.replace(/^(dr\.?\s*)+/i, '');
  return `Dr. ${stripped}`;
}

function formatPmdc(pmdc?: string | null): string {
  if (!pmdc) return '';
  const cleaned = pmdc.replace(/^pmdc[:\-\s]*/i, '').trim();
  return cleaned ? ` (PMDC: ${cleaned})` : '';
}

export const DoctorHeader: React.FC<DoctorHeaderProps> = ({
  user,
  isVerified,
  doctorProfile,
  totalPatients,
  pendingRequestsCount,
  totalEEGsCount = 0,
  totalMedsCount = 0,
}) => {
  return (
    <header className="doctor-header-section" aria-label="Doctor Clinical Workspace Header">
      {/* ── Top Bar with Identity & Verification ── */}
      <div className="doctor-identity-bar">
        <div className="doctor-identity-info">
          <div className="doctor-avatar-badge" aria-hidden="true">
            <Stethoscope size={26} />
          </div>
          <div>
            <div className="doctor-title-row">
              <h1 className="doctor-main-title">Neurology Clinical Console</h1>
              {isVerified ? (
                <span className="clinical-badge verified" title="PMDC Medical License Verified">
                  <CheckCircle2 size={13} />
                  <span>PMDC Verified Practitioner</span>
                </span>
              ) : (
                <span className="clinical-badge unverified" title="PMDC Verification Pending">
                  <ShieldAlert size={13} />
                  <span>PMDC Verification Pending</span>
                </span>
              )}
            </div>
            <p className="doctor-subtitle">
              Welcome, <strong>{formatDoctorName(user?.full_name)}</strong>
              {doctorProfile?.specialty && ` · ${doctorProfile.specialty}`}
              {doctorProfile?.pmdc_number && formatPmdc(doctorProfile.pmdc_number)}
              {doctorProfile?.hospital_affiliation && ` · ${doctorProfile.hospital_affiliation}`}
            </p>
          </div>
        </div>

        {/* ── High-Level Clinical Snapshot Counters ── */}
        <div className="doctor-stats-ribbon" role="region" aria-label="Clinical Snapshot">
          <div className="doctor-stat-pill">
            <Users size={16} className="stat-icon patient-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{totalPatients}</span>
              <span className="stat-pill-label">Patients</span>
            </div>
          </div>

          <div className={`doctor-stat-pill ${pendingRequestsCount > 0 ? 'has-pending' : ''}`}>
            <Clock size={16} className="stat-icon pending-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{pendingRequestsCount}</span>
              <span className="stat-pill-label">Requests</span>
            </div>
            {pendingRequestsCount > 0 && <span className="pulse-dot" aria-label="New Requests Available" />}
          </div>

          <div className="doctor-stat-pill">
            <BrainCircuit size={16} className="stat-icon eeg-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{totalEEGsCount}</span>
              <span className="stat-pill-label">EEGs</span>
            </div>
          </div>

          <div className="doctor-stat-pill">
            <Pill size={16} className="stat-icon med-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{totalMedsCount}</span>
              <span className="stat-pill-label">Regimens</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Unverified Clinical Lockdown Banner ── */}
      {!isVerified && (
        <div className="doctor-lockdown-banner" role="alert">
          <Lock size={20} className="lockdown-icon" aria-hidden="true" />
          <div className="lockdown-text">
            <h4>Clinical Prescribing &amp; Uploads Temporarily Locked</h4>
            <p>
              Your PMDC medical license registration is currently awaiting verification by a platform administrator.
              Once verified, prescribing and diagnostic EEG upload actions will unlock automatically.
            </p>
          </div>
        </div>
      )}
    </header>
  );
};
