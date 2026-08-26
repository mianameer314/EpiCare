import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Clock, PlusCircle, FileText } from 'lucide-react';
import { seizuresApi, type ManualSeizureLog } from '../../../api/seizures';
import type { ConnectedPatient } from '../../../api/connections';

interface CaretakerSeizureHistoryProps {
  patient: ConnectedPatient;
  onOpenLogSeizureModal: () => void;
}

export const CaretakerSeizureHistory: React.FC<CaretakerSeizureHistoryProps> = ({
  patient,
  onOpenLogSeizureModal,
}) => {
  const patientUserId = patient.patient?.id;
  const canProxy = patient.can_proxy ?? false;

  const { data: seizuresData, isLoading } = useQuery({
    queryKey: ['seizures', 'caretaker-list', patientUserId],
    queryFn: () => seizuresApi.getManualLogs({ patient_user_id: patientUserId, limit: 50 }),
    enabled: !!patientUserId,
  });

  const seizures: ManualSeizureLog[] = Array.isArray(seizuresData) ? seizuresData : [];

  const formatDateTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <section className="glass-card caretaker-tab-content-card" aria-label="Seizure Logs & History">
      <div className="tab-card-header">
        <div>
          <h3 className="tab-card-title">Recorded Seizure Episodes &amp; Observations</h3>
          <p className="tab-card-subtitle">
            Longitudinal seizure episode log for <strong>{patient.patient?.full_name}</strong>.
          </p>
        </div>

        {canProxy && (
          <button
            type="button"
            className="btn btn-primary btn-md"
            onClick={onOpenLogSeizureModal}
          >
            <PlusCircle size={15} />
            <span>Log Seizure Event</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="skeleton-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: '72px', borderRadius: '12px' }} />
          ))}
        </div>
      ) : seizures.length === 0 ? (
        <div className="empty-state-container">
          <Activity size={44} className="empty-state-icon" />
          <h4>No Seizure Events Recorded</h4>
          <p>
            No seizures have been logged for {patient.patient?.full_name}.
            {canProxy ? ' You can record observed episodes using the button above.' : ''}
          </p>
        </div>
      ) : (
        <div className="seizure-episodes-list">
          {seizures.map((sz: ManualSeizureLog) => (
            <div key={sz.id} className="seizure-episode-item">
              <div className="seizure-item-icon-wrap">
                <Activity size={18} />
              </div>

              <div className="seizure-item-main">
                <div className="seizure-item-top">
                  <span className="seizure-type-badge">{sz.seizure_type || 'Unclassified Episode'}</span>
                  <span className="seizure-time-tag">
                    <Clock size={12} />
                    <span>{formatDateTime(sz.occurred_at)}</span>
                  </span>
                </div>

                <div className="seizure-meta-row">
                  <span className="meta-pill">
                    Duration: <strong>{sz.duration_seconds ? `${sz.duration_seconds}s` : 'Unknown'}</strong>
                  </span>
                  {sz.auras_felt && (
                    <span className="meta-pill aura">
                      Aura: <strong>{Array.isArray(sz.auras_felt) ? sz.auras_felt.join(', ') : sz.auras_felt}</strong>
                    </span>
                  )}
                  {sz.post_ictal_symptoms && (
                    <span className="meta-pill severity">
                      Post-ictal: <strong>{Array.isArray(sz.post_ictal_symptoms) ? sz.post_ictal_symptoms.join(', ') : sz.post_ictal_symptoms}</strong>
                    </span>
                  )}
                </div>

                {sz.notes && (
                  <div className="seizure-notes-box">
                    <FileText size={13} className="notes-icon" />
                    <span>{sz.notes}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
