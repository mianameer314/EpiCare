import React, { useState, useRef, useEffect } from 'react';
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
  ChevronDown,
  Check,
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
  const [mobileDropdownOpen, setMobileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const tabs: { key: CaretakerPatientTabType; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'OVERVIEW', label: 'Overview & Vitals', icon: <Activity size={15} /> },
    { key: 'SEIZURES', label: 'Seizure Logs & Events', icon: <History size={15} />, count: seizuresCount },
    { key: 'MEDICATIONS', label: 'Medication Regimen', icon: <Pill size={15} /> },
    { key: 'EMERGENCY', label: 'Emergency Protocol', icon: <Siren size={15} /> },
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

      {/* ── Desktop Segmented Navigation Tabs (min-width: 769px) ── */}
      <nav className="patient-workspace-nav desktop-only" aria-label="Caregiver Patient Workspace Tabs">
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
