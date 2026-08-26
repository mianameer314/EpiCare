import React from 'react';
import {
  Activity,
  Calendar,
  Flame,
  ShieldCheck,
  Moon,
  Siren,
  Lock,
  PlusCircle,
  Clock,
  BrainCircuit,
} from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import type { DashboardStats } from '../../../api/dashboard';

interface CaretakerPatientOverviewProps {
  patient: ConnectedPatient;
  stats?: DashboardStats | null;
  statsLoading?: boolean;
  onOpenLogSeizureModal: () => void;
  onOpenLogSleepModal: () => void;
  onTriggerSos: () => void;
  isSosPending?: boolean;
}

export const CaretakerPatientOverview: React.FC<CaretakerPatientOverviewProps> = ({
  patient,
  stats,
  statsLoading = false,
  onOpenLogSeizureModal,
  onOpenLogSleepModal,
  onTriggerSos,
  isSosPending = false,
}) => {
  const canProxy = patient.can_proxy ?? false;

  return (
    <div className="caretaker-overview-stack" role="region" aria-label="Patient Health Overview">
      {/* ── Caregiver Proxy Action Bar ── */}
      <section className="caretaker-actions-card">
        <div className="caretaker-actions-header">
          <div>
            <h3 className="caretaker-actions-title">Caregiver Proxy Logging &amp; Immediate Assistance</h3>
            <p className="caretaker-actions-sub">
              Quickly record observations or trigger emergency protocol on behalf of {patient.patient?.full_name}.
            </p>
          </div>

          <div className="caretaker-action-buttons">
            <button
              type="button"
              className="btn btn-outline btn-md caretaker-log-btn"
              onClick={onOpenLogSleepModal}
              disabled={!canProxy}
              title={!canProxy ? 'Disabled: Patient must enable Proxy Write Access' : 'Log sleep duration & quality'}
            >
              {!canProxy ? <Lock size={15} /> : <Moon size={16} />}
              <span>Log Sleep</span>
            </button>

            <button
              type="button"
              className="btn btn-primary btn-md caretaker-log-btn"
              onClick={onOpenLogSeizureModal}
              disabled={!canProxy}
              title={!canProxy ? 'Disabled: Patient must enable Proxy Write Access' : 'Log observed seizure episode'}
            >
              {!canProxy ? <Lock size={15} /> : <PlusCircle size={16} />}
              <span>Log Seizure Event</span>
            </button>

            <button
              type="button"
              className="btn btn-md caretaker-sos-btn"
              onClick={onTriggerSos}
              disabled={!canProxy || isSosPending}
              title={!canProxy ? 'Disabled: Proxy permission required to trigger SOS' : 'Trigger patient emergency SOS'}
            >
              <Siren size={16} className="sos-pulse-icon" />
              <span>Trigger Patient SOS</span>
            </button>
          </div>
        </div>

        {/* Read-Only Notice if Proxy is False */}
        {!canProxy && (
          <div className="caretaker-read-only-banner">
            <Lock size={15} className="banner-icon" />
            <div className="banner-text">
              <strong>Proxy Write Access is disabled by the patient.</strong> {patient.patient?.full_name} can enable this checkbox anytime in their <strong>Care Network</strong> tab to allow you to log seizures and sleep.
            </div>
          </div>
        )}
      </section>

      {/* ── 4-Card Clinical Telemetry Ribbon ── */}
      <section className="vitals-telemetry-section" aria-label="30-Day Clinical Telemetry">
        <div className="section-title-row">
          <div className="section-title-left">
            <Activity size={18} className="section-icon" />
            <h3>30-Day Clinical Telemetry &amp; Vitals</h3>
          </div>
          <span className="telemetry-badge">Live Caregiver Feed</span>
        </div>

        <div className="vitals-grid">
          {/* Card 1: 30D Seizures */}
          <div className="vital-card-glass alert-border">
            <div className="vital-card-header">
              <span className="vital-card-label">SEIZURES (PAST 30D)</span>
              <div className="vital-card-icon-wrap red-pulse">
                <Activity size={15} />
              </div>
            </div>
            <div className="vital-card-body">
              <div className="vital-main-val red-text">
                {statsLoading ? '...' : stats?.total_seizures_past_30_days ?? 0}
                <span className="vital-unit">logged</span>
              </div>
              <p className="vital-caption">
                {stats && stats.total_seizures_past_30_days > 0
                  ? '⚠️ Requires attentive monitoring'
                  : 'Stable baseline recorded'}
              </p>
            </div>
          </div>

          {/* Card 2: Seizure-Free Days */}
          <div className="vital-card-glass success-border">
            <div className="vital-card-header">
              <span className="vital-card-label">DAYS SEIZURE-FREE</span>
              <div className="vital-card-icon-wrap green-pulse">
                <Calendar size={15} />
              </div>
            </div>
            <div className="vital-card-body">
              <div className="vital-main-val green-text">
                {statsLoading ? '...' : stats?.days_since_last_seizure ?? '30+'}
                <span className="vital-unit">days streak</span>
              </div>
              <p className="vital-caption">Consecutive days without event</p>
            </div>
          </div>

          {/* Card 3: Medication Adherence */}
          <div className="vital-card-glass blue-border">
            <div className="vital-card-header">
              <span className="vital-card-label">AED ADHERENCE</span>
              <div className="vital-card-icon-wrap blue-pulse">
                <ShieldCheck size={15} />
              </div>
            </div>
            <div className="vital-card-body">
              <div className="vital-main-val blue-text">
                {statsLoading ? '...' : `${stats?.medication_adherence_percent ?? 0}%`}
              </div>
              <div className="vital-progress-track">
                <div
                  className="vital-progress-bar"
                  style={{ width: `${Math.min(100, Math.max(0, stats?.medication_adherence_percent ?? 0))}%` }}
                />
              </div>
              <p className="vital-caption">
                {(stats?.medication_adherence_percent ?? 0) >= 80 ? 'Optimal Compliance' : 'Moderate Adherence'}
              </p>
            </div>
          </div>

          {/* Card 4: Medication Streak */}
          <div className="vital-card-glass amber-border">
            <div className="vital-card-header">
              <span className="vital-card-label">MEDICATION STREAK</span>
              <div className="vital-card-icon-wrap amber-pulse">
                <Flame size={15} />
              </div>
            </div>
            <div className="vital-card-body">
              <div className="vital-main-val amber-text">
                {statsLoading ? '...' : `${stats?.medication_streak ?? 0}`}
                <span className="vital-unit">days</span>
              </div>
              <p className="vital-caption">Consecutive doses taken on time</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Caregiver Clinical Insights & Protocol Summary ── */}
      <div className="caretaker-insights-grid">
        <div className="glass-card caretaker-insight-card">
          <div className="card-header-clean">
            <div className="card-header-icon green-bg">
              <Clock size={16} />
            </div>
            <div>
              <h4>Caregiver Routine Guidelines</h4>
              <p>Standard neurological support practices for {patient.patient?.full_name}</p>
            </div>
          </div>
          <ul className="caretaker-guidelines-list">
            <li>
              <strong>Sleep Monitoring:</strong> Ensure patient maintains regular sleep hours. Sleep deprivation is a primary seizure trigger.
            </li>
            <li>
              <strong>Timely Dose Verification:</strong> Confirm morning and evening antiepileptic doses are taken promptly with water.
            </li>
            <li>
              <strong>Post-Ictal Safety:</strong> Keep patient on their side (recovery position) during and after any seizure episode.
            </li>
          </ul>
        </div>

        <div className="glass-card caretaker-insight-card">
          <div className="card-header-clean">
            <div className="card-header-icon blue-bg">
              <BrainCircuit size={16} />
            </div>
            <div>
              <h4>Clinical Sync Status</h4>
              <p>Direct synchronization with managing neurologist</p>
            </div>
          </div>
          <div className="sync-status-details">
            <div className="sync-status-row">
              <span className="sync-label">Caregiver Relay:</span>
              <span className="sync-value live-green">Connected &amp; Active</span>
            </div>
            <div className="sync-status-row">
              <span className="sync-label">Emergency SOS Link:</span>
              <span className="sync-value live-green">GPS Auto-Dispatch Ready</span>
            </div>
            <div className="sync-status-row">
              <span className="sync-label">Proxy Permissions:</span>
              <span className={`sync-value ${canProxy ? 'live-green' : 'amber-text'}`}>
                {canProxy ? 'Write Access Granted' : 'Read-Only Observation'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
