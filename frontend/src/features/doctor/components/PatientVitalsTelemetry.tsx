import React from 'react';
import { Activity, ShieldAlert, Zap, Moon, Pill, CheckCircle2, TrendingDown } from 'lucide-react';
import type { DashboardStats } from '../../../api/dashboard';

interface PatientVitalsTelemetryProps {
  stats?: DashboardStats | null;
  isLoading?: boolean;
}

export const PatientVitalsTelemetry: React.FC<PatientVitalsTelemetryProps> = ({
  stats,
  isLoading = false,
}) => {
  const adherence = stats?.medication_adherence_percent ?? 0;
  const adherenceColor =
    adherence >= 80 ? 'var(--color-success)' : adherence >= 60 ? 'var(--color-warning)' : 'var(--color-error)';
  const adherenceStatus =
    adherence >= 80 ? 'Optimal Adherence' : adherence >= 60 ? 'Moderate Adherence' : 'Low Adherence (Action Req.)';

  return (
    <section className="vitals-telemetry-section" aria-label="30-Day Clinical Metrics and Telemetry">
      <div className="section-header-row">
        <div className="section-title-group">
          <Activity size={18} className="section-icon" />
          <h3 className="section-title">30-Day Clinical Telemetry &amp; Vitals</h3>
        </div>
        <span className="telemetry-live-tag">Longitudinal Telemetry</span>
      </div>

      <div className="telemetry-bento-grid">
        {/* Metric 1: Seizures Past 30 Days */}
        <div className="telemetry-card seizure-metric-card">
          <div className="metric-header">
            <span className="metric-label">Seizures (Past 30d)</span>
            <div className="metric-icon-bubble seizure-bubble">
              <Zap size={14} />
            </div>
          </div>
          <div className="metric-value-row">
            <span className="metric-primary-value seizure-val">
              {isLoading ? '...' : stats?.total_seizures_past_30_days ?? 0}
            </span>
            <span className="metric-unit">logged</span>
          </div>
          <div className="metric-footer-note">
            {(stats?.total_seizures_past_30_days ?? 0) === 0 ? (
              <span className="note-success">
                <CheckCircle2 size={12} /> Seizure-free past 30 days
              </span>
            ) : (
              <span className="note-alert">
                <ShieldAlert size={12} /> Requires active monitoring
              </span>
            )}
          </div>
        </div>

        {/* Metric 2: Days Seizure-Free */}
        <div className="telemetry-card streak-metric-card">
          <div className="metric-header">
            <span className="metric-label">Days Seizure-Free</span>
            <div className="metric-icon-bubble streak-bubble">
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="metric-value-row">
            <span className="metric-primary-value streak-val">
              {isLoading ? '...' : stats?.days_since_last_seizure ?? '30+'}
            </span>
            <span className="metric-unit">days streak</span>
          </div>
          <div className="metric-footer-note">
            <span className="note-streak">Consecutive days without event</span>
          </div>
        </div>

        {/* Metric 3: Medication Adherence */}
        <div className="telemetry-card adherence-metric-card">
          <div className="metric-header">
            <span className="metric-label">AED Adherence</span>
            <div className="metric-icon-bubble adherence-bubble">
              <Pill size={14} />
            </div>
          </div>
          <div className="metric-value-row">
            <span className="metric-primary-value" style={{ color: adherenceColor }}>
              {isLoading ? '...' : `${adherence}%`}
            </span>
          </div>
          {/* Adherence Progress Bar */}
          <div className="adherence-bar-track">
            <div
              className="adherence-bar-fill"
              style={{
                width: `${Math.min(100, Math.max(0, adherence))}%`,
                background: adherenceColor,
              }}
            />
          </div>
          <div className="metric-footer-note">
            <span style={{ color: adherenceColor, fontSize: '11px', fontWeight: 600 }}>
              {adherenceStatus}
            </span>
          </div>
        </div>

        {/* Metric 4: Avg Sleep Duration */}
        <div className="telemetry-card sleep-metric-card">
          <div className="metric-header">
            <span className="metric-label">Avg Sleep Duration</span>
            <div className="metric-icon-bubble sleep-bubble">
              <Moon size={14} />
            </div>
          </div>
          <div className="metric-value-row">
            <span className="metric-primary-value sleep-val">
              {isLoading ? '...' : `${stats?.avg_sleep_hours ?? 0}`}
            </span>
            <span className="metric-unit">hrs / night</span>
          </div>
          <div className="metric-footer-note">
            {(stats?.avg_sleep_hours ?? 0) >= 7 ? (
              <span className="note-success">
                <CheckCircle2 size={12} /> Restful sleep pattern
              </span>
            ) : (
              <span className="note-alert">
                <TrendingDown size={12} /> Sub-optimal sleep duration
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
