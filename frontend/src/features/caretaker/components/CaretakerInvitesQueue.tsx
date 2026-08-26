import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, CheckCircle2, XCircle, Mail, ShieldCheck, Lock } from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import { PatientAvatar } from '../../../components/shared/PatientAvatar';

interface CaretakerInvitesQueueProps {
  invites: ConnectedPatient[];
  onApprove: (connectionId: number) => void;
  onReject: (connectionId: number) => void;
  isApproving?: boolean;
  isRejecting?: boolean;
}

export const CaretakerInvitesQueue: React.FC<CaretakerInvitesQueueProps> = ({
  invites,
  onApprove,
  onReject,
  isApproving = false,
  isRejecting = false,
}) => {
  if (invites.length === 0) return null;

  return (
    <motion.section
      className="pending-invites-card"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      aria-label="Pending Caregiver Invitations"
    >
      <div className="pending-invites-header">
        <div className="pending-title-group">
          <div className="pending-icon-wrap" aria-hidden="true">
            <UserPlus size={18} />
          </div>
          <div>
            <h3 className="pending-title">
              Pending Patient Caregiver Invitations ({invites.length})
            </h3>
            <p className="pending-subtitle">
              Patients who have designated you as their authorized caregiver.
            </p>
          </div>
        </div>
        <span className="pending-count-tag">Action Required</span>
      </div>

      <div className="pending-invites-list" role="list">
        <AnimatePresence>
          {invites.map((inv: ConnectedPatient) => (
            <motion.div
              key={inv.connection_id}
              className="pending-invite-item"
              layout
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="listitem"
            >
              <div className="pending-patient-details">
                <PatientAvatar
                  patientId={inv.patient?.id}
                  name={inv.patient?.full_name}
                  photoUrl={inv.patient?.profile_photo_url}
                  size="sm"
                  className="pending-patient-avatar"
                />
                <div>
                  <div className="pending-patient-name">{inv.patient?.full_name}</div>
                  <div className="pending-patient-email">
                    <Mail size={12} />
                    <span>{inv.patient?.email}</span>
                  </div>
                  <div className="pending-patient-proxy-tag">
                    {inv.can_proxy ? (
                      <span className="proxy-badge write">
                        <ShieldCheck size={11} /> Proxy Write Access
                      </span>
                    ) : (
                      <span className="proxy-badge readonly">
                        <Lock size={11} /> Read-Only View
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pending-patient-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm btn-decline"
                  onClick={() => onReject(inv.connection_id)}
                  disabled={isRejecting || isApproving}
                  aria-label={`Decline invitation from ${inv.patient?.full_name}`}
                >
                  <XCircle size={14} />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm btn-accept"
                  onClick={() => onApprove(inv.connection_id)}
                  disabled={isApproving || isRejecting}
                  aria-label={`Accept caregiver invitation from ${inv.patient?.full_name}`}
                >
                  <CheckCircle2 size={14} />
                  <span>Accept Invite</span>
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.section>
  );
};
