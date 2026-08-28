import React, { useState, useRef, useEffect } from 'react';
import {
  Activity,
  BrainCircuit,
  FileText,
  Mail,
  Calendar,
  UserCheck,
  ChevronDown,
  Check,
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
  const [mobileDropdownOpen, setMobileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const tabs: { key: DoctorPatientTabType; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'OVERVIEW', label: 'Overview & Vitals', icon: <Activity size={15} /> },
    { key: 'EEG', label: 'EEG Diagnostics', icon: <BrainCircuit size={15} />, count: eegSessionsCount },
    { key: 'RECORDS', label: 'Medical Records & Reports', icon: <FileText size={15} /> },
  ];

  const currentTab = tabs.find((t) => t.key === activeTab) || tabs[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMobileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

      {/* ── Desktop Segmented Navigation Tabs (min-width: 769px) ── */}
      <nav className="patient-workspace-nav desktop-only" aria-label="Patient Workspace Tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`patient-nav-tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => onTabChange(tab.key)}
            aria-selected={activeTab === tab.key}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span className="tab-count-pill">{tab.count}</span>
            )}
          </button>
        ))}
      </nav>

      {/* ── Mobile Neumorphic Dropdown Menu (max-width: 768px) ── */}
      <div className="patient-workspace-mobile-nav mobile-only" ref={dropdownRef}>
        <button
          type="button"
          className={`patient-mobile-dropdown-btn ${mobileDropdownOpen ? 'open' : ''}`}
          onClick={() => setMobileDropdownOpen((prev) => !prev)}
          aria-expanded={mobileDropdownOpen}
          aria-haspopup="listbox"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {currentTab.icon}
            <span>{currentTab.label}</span>
            {currentTab.count !== undefined && currentTab.count > 0 && (
              <span className="tab-count-pill">{currentTab.count}</span>
            )}
          </div>
          <ChevronDown
            size={16}
            style={{
              transition: 'transform 0.2s ease',
              transform: mobileDropdownOpen ? 'rotate(180deg)' : 'none',
              color: 'var(--color-primary, #2d5a3f)',
            }}
          />
        </button>

        {mobileDropdownOpen && (
          <div className="patient-mobile-dropdown-menu" role="listbox">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  className={`patient-mobile-dropdown-item ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    onTabChange(tab.key);
                    setMobileDropdownOpen(false);
                  }}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.count !== undefined && tab.count > 0 && (
                      <span className="tab-count-pill">{tab.count}</span>
                    )}
                  </div>
                  {isSelected && <Check size={14} style={{ color: 'var(--color-primary, #2d5a3f)' }} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

