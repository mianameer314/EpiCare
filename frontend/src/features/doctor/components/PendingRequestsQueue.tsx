import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, UserPlus, Mail } from 'lucide-react';
import type { ConnectedPatient } from '../../../api/connections';
import { PatientAvatar } from '../../../components/shared/PatientAvatar';

interface PendingRequestsQueueProps {
  pendingRequests: ConnectedPatient[];
  onApprove: (connectionId: number) => void;
  onReject: (connectionId: number) => void;
  isApproving?: boolean;
  isRejecting?: boolean;
}

export const PendingRequestsQueue: React.FC<PendingRequestsQueueProps> = ({
  pendingRequests,
  onApprove,
  onReject,
  isApproving = false,
  isRejecting = false,
}) => {
  if (pendingRequests.length === 0) return null;

  return (
    <motion.section
      className="pending-requests-card"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      aria-label="Pending Patient Connection Requests"
    >
      <div className="pending-requests-header">
        <div className="pending-title-group">
          <div className="pending-icon-wrap" aria-hidden="true">
            <UserPlus size={18} />
          </div>
          <div>
            <h3 className="pending-title">
              Pending Patient Connection Requests ({pendingRequests.length})
            </h3>
            <p className="pending-subtitle">
              Patients who have selected you as their primary managing neurologist.
            </p>
          </div>
        </div>
        <span className="pending-count-tag">Action Required</span>
      </div>

      <div className="pending-requests-list" role="list">
        <AnimatePresence>
          {pendingRequests.map((req: ConnectedPatient) => (
            <motion.div
              key={req.connection_id}
              className="pending-patient-item"
              layout
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="listitem"
            >
              <div className="pending-patient-details">
                <PatientAvatar
                  patientId={req.patient?.id}
                  name={req.patient?.full_name}
                  photoUrl={req.patient?.profile_photo_url}
                  size="sm"
                  className="pending-patient-avatar"
                />
                <div>
                  <div className="pending-patient-name">{req.patient?.full_name}</div>
                  <div className="pending-patient-email">
                    <Mail size={12} />
                    <span>{req.patient?.email}</span>
                  </div>
                </div>
              </div>

              <div className="pending-patient-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm btn-decline"
                  onClick={() => onReject(req.connection_id)}
                  disabled={isRejecting || isApproving}
                  aria-label={`Decline connection request from ${req.patient?.full_name}`}
                >
                  <XCircle size={14} />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm btn-accept"
                  onClick={() => onApprove(req.connection_id)}
                  disabled={isApproving || isRejecting}
                  aria-label={`Accept connection request from ${req.patient?.full_name}`}
                >
                  <CheckCircle2 size={14} />
                  <span>Accept Patient</span>
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.section>
  );
};
