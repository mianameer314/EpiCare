import React from 'react';
import {
  Activity,
  History,
  Pill,
  Siren,
  Mail,
  Calendar,
  ShieldCheck,
  Lock,
  UserCheck,
} from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import { PatientAvatar } from '../../../components/shared/PatientAvatar';

export type CaretakerPatientTabType = 'OVERVIEW' | 'SEIZURES' | 'MEDICATIONS' | 'EMERGENCY';

interface ActivePatientCaretakerHeroProps {
  patient: ConnectedPatient;
  activeTab: CaretakerPatientTabType;
  onTabChange: (tab: CaretakerPatientTabType) => void;
  seizuresCount?: number;
}

export const ActivePatientCaretakerHero: React.FC<ActivePatientCaretakerHeroProps> = ({
  patient,
  activeTab,
  onTabChange,
  seizuresCount = 0,
}) => {
  const canProxy = patient.can_proxy ?? false;

  return (
    <section className="active-patient-hero-card" aria-label="Active Patient Focus Card">
      {/* ── Top Row: Identity & Status ── */}
      <div className="patient-hero-top-row">
        <div className="patient-hero-identity">
          <PatientAvatar
            patientId={patient.patient?.id}
            name={patient.patient?.full_name}
            photoUrl={patient.patient?.profile_photo_url}
            size="lg"
            className="patient-hero-avatar"
            clickable={true}
          />

          <div className="patient-hero-text">
            <div className="patient-hero-badge-row">
              <span className="clinical-focus-tag">
                <UserCheck size={12} />
                <span>Patient Focus</span>
              </span>

              {canProxy ? (
                <span className="caretaker-proxy-tag enabled" title="You have permission to log health vitals for this patient">
                  <ShieldCheck size={12} />
                  <span>Proxy Logging Enabled</span>
                </span>
              ) : (
                <span className="caretaker-proxy-tag read-only" title="Read-only view. Patient can enable proxy logging in Care Network">
                  <Lock size={12} />
                  <span>Read-Only View</span>
                </span>
              )}

              {patient.gender && (
                <span className="patient-demographic-tag">{patient.gender}</span>
              )}
            </div>

            <h2 className="patient-hero-name">{patient.patient?.full_name}</h2>

            <div className="patient-hero-meta-row">
              <span className="meta-item">
                <Mail size={12} />
                <span>{patient.patient?.email}</span>
              </span>
              {patient.date_of_birth && (
                <span className="meta-item">
                  <Calendar size={12} />
                  <span>DOB: {patient.date_of_birth}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Segmented Navigation Tabs ── */}
      <nav className="patient-workspace-nav" aria-label="Caregiver Patient Workspace Tabs">
        <button
          type="button"
          className={`patient-nav-tab ${activeTab === 'OVERVIEW' ? 'active' : ''}`}
          onClick={() => onTabChange('OVERVIEW')}
          aria-selected={activeTab === 'OVERVIEW'}
        >
          <Activity size={15} />
          <span>Overview &amp; Vitals</span>
        </button>

        <button
          type="button"
          className={`patient-nav-tab ${activeTab === 'SEIZURES' ? 'active' : ''}`}
          onClick={() => onTabChange('SEIZURES')}
          aria-selected={activeTab === 'SEIZURES'}
        >
          <History size={15} />
          <span>Seizure Logs &amp; Events</span>
          {seizuresCount > 0 && <span className="tab-count-pill">{seizuresCount}</span>}
        </button>

        <button
          type="button"
          className={`patient-nav-tab ${activeTab === 'MEDICATIONS' ? 'active' : ''}`}
          onClick={() => onTabChange('MEDICATIONS')}
          aria-selected={activeTab === 'MEDICATIONS'}
        >
          <Pill size={15} />
          <span>Medication Regimen</span>
        </button>

        <button
          type="button"
          className={`patient-nav-tab ${activeTab === 'EMERGENCY' ? 'active' : ''}`}
          onClick={() => onTabChange('EMERGENCY')}
          aria-selected={activeTab === 'EMERGENCY'}
        >
          <Siren size={15} />
          <span>Emergency Protocol</span>
        </button>
      </nav>
    </section>
  );
};
