import React from 'react';
import {
  Activity,
  BrainCircuit,
  FileText,
  Mail,
  Calendar,
  UserCheck,
} from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import { PatientAvatar } from '../../../components/shared/PatientAvatar';

export type DoctorPatientTabType = 'OVERVIEW' | 'EEG' | 'RECORDS';

interface ActivePatientHeroProps {
  patient: ConnectedPatient;
  activeTab: DoctorPatientTabType;
  onTabChange: (tab: DoctorPatientTabType) => void;
  eegSessionsCount?: number;
}

export const ActivePatientHero: React.FC<ActivePatientHeroProps> = ({
  patient,
  activeTab,
  onTabChange,
  eegSessionsCount = 0,
}) => {
  return (
    <section className="active-patient-hero-card" aria-label="Active Patient Focus Card">
      {/* ── Top Row: Identity ── */}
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
                <span>Active Clinical Focus</span>
              </span>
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
      <nav className="patient-workspace-nav" aria-label="Patient Workspace Tabs">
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
          className={`patient-nav-tab ${activeTab === 'EEG' ? 'active' : ''}`}
          onClick={() => onTabChange('EEG')}
          aria-selected={activeTab === 'EEG'}
        >
          <BrainCircuit size={15} />
          <span>EEG Diagnostics</span>
          {eegSessionsCount > 0 && <span className="tab-count-pill">{eegSessionsCount}</span>}
        </button>

        <button
          type="button"
          className={`patient-nav-tab ${activeTab === 'RECORDS' ? 'active' : ''}`}
          onClick={() => onTabChange('RECORDS')}
          aria-selected={activeTab === 'RECORDS'}
        >
          <FileText size={15} />
          <span>Medical Records &amp; Reports</span>
        </button>
      </nav>
    </section>
  );
};

