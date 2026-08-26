import React from 'react';
import { HeartHandshake, Users, Clock, ShieldCheck } from 'lucide-react';
import type { User } from '../../../types/auth';

interface CaretakerHeaderProps {
  user: User | null;
  totalPatients: number;
  pendingInvitesCount: number;
}

export const CaretakerHeader: React.FC<CaretakerHeaderProps> = ({
  user,
  totalPatients,
  pendingInvitesCount,
}) => {
  return (
    <header className="caretaker-header-section" aria-label="Caregiver Workspace Header">
      <div className="caretaker-identity-bar">
        <div className="caretaker-identity-info">
          <div className="caretaker-avatar-badge" aria-hidden="true">
            <HeartHandshake size={26} />
          </div>
          <div>
            <div className="caretaker-title-row">
              <h1 className="caretaker-main-title">Caregiver Care Console</h1>
              <span className="caretaker-verified-tag" title="Authorized Caregiver Relay Active">
                <ShieldCheck size={13} />
                <span>Authorized Caregiver</span>
              </span>
            </div>
            <p className="caretaker-subtitle">
              Welcome, <strong>{user?.full_name || 'Caregiver'}</strong>. Monitoring clinical vitals and assisting designated patients.
            </p>
          </div>
        </div>

        {/* ── Stats Ribbon ── */}
        <div className="caretaker-stats-ribbon" role="region" aria-label="Caregiver Quick Stats">
          <div className="caretaker-stat-pill">
            <Users size={16} className="stat-icon patient-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{totalPatients}</span>
              <span className="stat-pill-label">Assigned Patients</span>
            </div>
          </div>

          <div className={`caretaker-stat-pill ${pendingInvitesCount > 0 ? 'has-pending' : ''}`}>
            <Clock size={16} className="stat-icon pending-icon" />
            <div className="stat-pill-content">
              <span className="stat-pill-value">{pendingInvitesCount}</span>
              <span className="stat-pill-label">Invitations</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
