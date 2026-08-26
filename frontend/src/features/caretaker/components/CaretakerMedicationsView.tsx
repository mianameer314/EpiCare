import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pill, Stethoscope, ShieldCheck } from 'lucide-react';
import { medicationsApi, type Medication } from '../../../api/medications';
import type { ConnectedPatient } from '../../../api/connections';

interface CaretakerMedicationsViewProps {
  patient: ConnectedPatient;
}

export const CaretakerMedicationsView: React.FC<CaretakerMedicationsViewProps> = ({
  patient,
}) => {
  const patientUserId = patient.patient?.id;

  const { data: medsData, isLoading } = useQuery({
    queryKey: ['medications', 'caretaker-list', patientUserId],
    queryFn: () => medicationsApi.getMedications({ patient_user_id: patientUserId, is_active: true }),
    enabled: !!patientUserId,
  });

  const medications: Medication[] = medsData?.items || (Array.isArray(medsData) ? medsData : []);

  return (
    <section className="glass-card caretaker-tab-content-card" aria-label="Prescribed Medications">
      <div className="tab-card-header">
        <div>
          <h3 className="tab-card-title">Prescribed Antiepileptic Therapy &amp; Regimen</h3>
          <p className="tab-card-subtitle">
            Active medications, dosages, and instructions for <strong>{patient.patient?.full_name}</strong>.
          </p>
        </div>
        <span className="telemetry-badge">
          <ShieldCheck size={13} />
          <span>Active Regimen</span>
        </span>
      </div>

      {isLoading ? (
        <div className="skeleton-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: '72px', borderRadius: '12px' }} />
          ))}
        </div>
      ) : medications.length === 0 ? (
        <div className="empty-state-container">
          <Pill size={44} className="empty-state-icon" />
          <h4>No Active Prescriptions Recorded</h4>
          <p>
            {patient.patient?.full_name} does not have any active antiepileptic medications logged in the system.
          </p>
        </div>
      ) : (
        <div className="medications-cards-grid">
          {medications.map((med: Medication) => (
            <div key={med.id} className="medication-regimen-card">
              <div className="med-card-top">
                <div className="med-icon-box">
                  <Pill size={20} />
                </div>
                <div>
                  <h4 className="med-title">{med.name}</h4>
                  {med.generic_name && (
                    <span className="med-generic-name">({med.generic_name})</span>
                  )}
                </div>
                <span className="med-status-pill">Active</span>
              </div>

              <div className="med-card-details">
                <div className="med-detail-row">
                  <span className="detail-label">Dosage:</span>
                  <span className="detail-value">{med.dosage}</span>
                </div>
                <div className="med-detail-row">
                  <span className="detail-label">Frequency:</span>
                  <span className="detail-value">{med.frequency}</span>
                </div>
                {med.intake_timing && (
                  <div className="med-detail-row">
                    <span className="detail-label">Timing:</span>
                    <span className="detail-value">{med.intake_timing}</span>
                  </div>
                )}
                {med.prescribed_by_name && (
                  <div className="med-detail-row prescriber">
                    <span className="detail-label">Prescriber:</span>
                    <span className="detail-value doc-name">
                      <Stethoscope size={12} />
                      <span>{med.prescribed_by_name}</span>
                    </span>
                  </div>
                )}
              </div>

              {med.notes && (
                <div className="med-notes-box">
                  <strong>Instructions:</strong> {med.notes}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
