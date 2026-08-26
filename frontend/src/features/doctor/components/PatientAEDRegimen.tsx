import { Pill, PlusCircle, Clock, Stethoscope, Calendar, Loader2, Quote } from 'lucide-react';
import type { Medication } from '../../../api/medications';
import type { User } from '../../../types/auth';

interface PatientAEDRegimenProps {
  medications: Medication[];
  patientName: string;
  currentUser: User | null;
  onOpenPrescribeModal: () => void;
  isLoading?: boolean;
  isVerified?: boolean;
}

function formatDoctorName(name?: string | null): string {
  if (!name) return 'Specialist';
  const trimmed = name.trim();
  const stripped = trimmed.replace(/^(dr\.?\s*)+/i, '');
  return `Dr. ${stripped}`;
}

export const PatientAEDRegimen: React.FC<PatientAEDRegimenProps> = ({
  medications,
  patientName,
  currentUser,
  onOpenPrescribeModal,
  isLoading = false,
  isVerified = true,
}) => {
  return (
    <section className="aed-regimen-section" aria-label="Prescribed AED Regimen and Therapy Plans">
      {/* ── Section Header ── */}
      <div className="section-header-row">
        <div className="section-title-group">
          <div className="aed-header-icon-wrap">
            <Pill size={18} />
          </div>
          <div>
            <h3 className="section-title">Prescribed AED Regimen &amp; Therapy</h3>
            <p className="section-subtitle">
              Active antiepileptic therapy and dosing schedules for <strong>{patientName}</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm btn-prescribe-cta"
          onClick={onOpenPrescribeModal}
          disabled={!isVerified}
          title={!isVerified ? 'PMDC verification required' : 'Prescribe new medication'}
        >
          <PlusCircle size={14} />
          <span>+ Prescribe AED</span>
        </button>
      </div>

      {/* ── Medication Cards Grid ── */}
      <div className="aed-content-container">
        {isLoading ? (
          <div className="aed-loading-state">
            <Loader2 size={24} className="animate-spin loading-spinner" />
            <span>Loading prescription records...</span>
          </div>
        ) : medications.length === 0 ? (
          <div className="aed-empty-state">
            <div className="empty-pill-icon-wrap">
              <Pill size={30} />
            </div>
            <h4>No Active Prescriptions on File</h4>
            <p>
              Assign an evidence-based antiepileptic regimen (e.g. Levetiracetam, Lamotrigine) to monitor patient adherence and seizure control.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-md"
              onClick={onOpenPrescribeModal}
              disabled={!isVerified}
            >
              <PlusCircle size={15} />
              <span>Prescribe First Regimen</span>
            </button>
          </div>
        ) : (
          <div className="aed-cards-grid">
            {medications.map((med) => {
              const isPrescribedByCurrentDoc = med.prescribed_by_doctor_id === currentUser?.id;

              return (
                <div key={med.id} className="aed-card">
                  {/* Card Top: Drug Name & Status */}
                  <div className="aed-card-top">
                    <div className="aed-drug-identity">
                      <div className="aed-drug-icon">
                        <Pill size={15} />
                      </div>
                      <div>
                        <h4 className="aed-drug-name">{med.name}</h4>
                        {med.generic_name && (
                          <span className="aed-generic-name">({med.generic_name})</span>
                        )}
                      </div>
                    </div>

                    <span className={`aed-status-tag ${med.is_active ? 'active-regimen' : 'inactive-regimen'}`}>
                      {med.is_active ? 'Active Therapy' : 'Discontinued'}
                    </span>
                  </div>

                  {/* Dosage & Timing Badges */}
                  <div className="aed-dosing-pill">
                    <span className="dosing-amount">{med.dosage}</span>
                    <span className="dosing-divider">·</span>
                    <span className="dosing-frequency">{med.frequency}</span>
                  </div>

                  <div className="aed-timing-row">
                    <Clock size={13} className="timing-icon" />
                    <span>{med.intake_timing || 'With water after meals'}</span>
                  </div>

                  {/* Prescriber Attribution */}
                  <div className="aed-prescriber-row">
                    <Stethoscope size={13} className="prescriber-icon" />
                    <span>
                      {isPrescribedByCurrentDoc
                        ? `Prescribed by You (${formatDoctorName(currentUser?.full_name)})`
                        : med.prescribed_by_name
                        ? `Prescribed by ${formatDoctorName(med.prescribed_by_name)}`
                        : 'Patient Self-Reported'}
                    </span>
                  </div>

                  {/* Clinical Notes / Directions */}
                  {med.notes && (
                    <div className="aed-notes-block">
                      <Quote size={12} className="notes-quote-icon" />
                      <p className="notes-text">"{med.notes}"</p>
                    </div>
                  )}

                  {/* Footer: Start Date */}
                  <div className="aed-card-footer">
                    <Calendar size={12} />
                    <span>
                      Initiated:{' '}
                      {new Date(med.start_date).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
