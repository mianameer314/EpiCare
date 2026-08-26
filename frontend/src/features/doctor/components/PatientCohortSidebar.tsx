import React, { useState, useMemo } from 'react';
import { Users, Search, ChevronRight, Mail, AlertCircle } from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import { Pagination } from '../../../components/ui/Pagination';
import { PatientAvatar } from '../../../components/shared/PatientAvatar';

interface PatientCohortSidebarProps {
  patients: ConnectedPatient[];
  selectedPatientId: number | null;
  onSelectPatient: (patientId: number) => void;
  isLoading?: boolean;
  pageSize?: number;
}

export const PatientCohortSidebar: React.FC<PatientCohortSidebarProps> = ({
  patients,
  selectedPatientId,
  onSelectPatient,
  isLoading = false,
  pageSize = 6,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Filter patients by search query
  const filteredPatients = useMemo(() => {
    if (!searchQuery.trim()) return patients;
    const q = searchQuery.toLowerCase();
    return patients.filter((p) => {
      const name = p.patient?.full_name?.toLowerCase() || '';
      const email = p.patient?.email?.toLowerCase() || '';
      return name.includes(q) || email.includes(q);
    });
  }, [patients, searchQuery]);

  const totalPages = Math.ceil(filteredPatients.length / pageSize) || 1;
  const paginatedPatients = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPatients.slice(start, start + pageSize);
  }, [filteredPatients, currentPage, pageSize]);

  return (
    <aside className="patient-cohort-sidebar" aria-label="Patient Cohort Navigation">
      {/* ── Sidebar Header ── */}
      <div className="cohort-header">
        <div className="cohort-title-row">
          <div className="cohort-icon-title">
            <div className="cohort-icon-aura" aria-hidden="true">
              <Users size={18} />
            </div>
            <div>
              <h2 className="cohort-title">My Patient Cohort</h2>
              <span className="cohort-sub-label">Active Clinical Roster</span>
            </div>
          </div>
          <span className="cohort-badge">{patients.length} Total</span>
        </div>
        <p className="cohort-description">
          Select a patient to review longitudinal telemetry, EEG spectrograms, and medications.
        </p>

        {/* Search Bar */}
        {patients.length > 0 && (
          <div className="cohort-search-wrap">
            <Search size={14} className="search-icon" aria-hidden="true" />
            <input
              type="text"
              className="cohort-search-input"
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Search patient cohort"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Cohort List Content ── */}
      <div className="cohort-list-container" role="list">
        {isLoading ? (
          <div className="cohort-skeleton-list">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="cohort-item-skeleton" />
            ))}
          </div>
        ) : patients.length === 0 ? (
          <div className="cohort-empty-state">
            <Users size={32} className="empty-icon" />
            <h4>No Connected Patients</h4>
            <p>
              Patients who select your PMDC profile will appear here automatically for clinical oversight.
            </p>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="cohort-empty-search">
            <AlertCircle size={24} className="empty-icon" />
            <p>No patients match "<strong>{searchQuery}</strong>"</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSearchQuery('')}
            >
              Clear Filter
            </button>
          </div>
        ) : (
          <div className="cohort-items">
            {paginatedPatients.map((p) => {
              const isSelected = p.patient?.id === selectedPatientId;

              return (
                <button
                  key={p.connection_id}
                  type="button"
                  className={`cohort-patient-card ${isSelected ? 'active-focus' : ''}`}
                  onClick={() => onSelectPatient(p.patient?.id)}
                  aria-current={isSelected ? 'true' : undefined}
                >
                  <PatientAvatar
                    patientId={p.patient?.id}
                    name={p.patient?.full_name}
                    photoUrl={p.patient?.profile_photo_url}
                    size="sm"
                    className="patient-avatar-circle"
                    showActiveDot={isSelected}
                  />

                  <div className="patient-card-info">
                    <div className="patient-card-name-row">
                      <span className="patient-name">{p.patient?.full_name}</span>
                      {isSelected && <span className="focus-pill">Active</span>}
                    </div>
                    <div className="patient-email-row">
                      <Mail size={11} className="email-icon" />
                      <span className="patient-email">{p.patient?.email}</span>
                    </div>
                  </div>

                  <ChevronRight
                    size={16}
                    className={`patient-chevron ${isSelected ? 'chevron-active' : ''}`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Pagination ── */}
      {filteredPatients.length > pageSize && (
        <div className="cohort-pagination-wrapper">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredPatients.length}
            pageSize={pageSize}
            itemName="patients"
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </aside>
  );
};
