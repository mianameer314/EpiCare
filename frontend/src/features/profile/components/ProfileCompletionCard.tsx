import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, Plus } from 'lucide-react';
import type { MissingFieldItem } from '../utils/profileUtils';

interface ProfileCompletionCardProps {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: MissingFieldItem[];
  onJumpToField: (field: MissingFieldItem) => void;
}

export function ProfileCompletionCard({
  percentage,
  completedCount,
  totalCount,
  missingFields,
  onJumpToField,
}: ProfileCompletionCardProps) {
  const [isCompletionCardHidden, setIsCompletionCardHidden] = useState(false);

  useEffect(() => {
    if (percentage < 100) {
      setIsCompletionCardHidden(false);
    } else if (percentage === 100) {
      const timer = setTimeout(() => {
        setIsCompletionCardHidden(true);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [percentage]);

  return (
    <AnimatePresence>
      {!isCompletionCardHidden && (
        <motion.div
          key="profile-completion-card"
          initial={{ opacity: 0, height: 0, y: -8 }}
          animate={{ opacity: 1, height: 'auto', y: 0 }}
          exit={{ opacity: 0, height: 0, y: -8, marginBottom: 0 }}
          transition={{ duration: 0.4, ease: 'easeInOut' }}
          style={{ overflow: 'hidden' }}
          className={`profile-completion-card glass-panel ${percentage === 100 ? 'complete' : ''}`}
        >
          <div className="completion-top-row">
            <div
              className={`completion-percentage-circle ${
                percentage === 100
                  ? 'complete'
                  : percentage < 50
                  ? 'low'
                  : ''
              }`}
            >
              <span>{percentage}%</span>
            </div>

            <div className="completion-info">
              <div className="completion-title-row">
                <h3>
                  {percentage === 100
                    ? '🎉 Profile 100% Complete & Clinically Ready'
                    : 'Complete Your Clinical Profile'}
                </h3>
                <span className={`completion-status-pill ${percentage === 100 ? 'complete' : ''}`}>
                  <Activity size={12} />
                  <span>{completedCount} of {totalCount} Fields Completed</span>
                </span>
              </div>
              <p className="completion-subtitle">
                {percentage === 100
                  ? 'Your clinical medical record, emergency contacts, and diagnostic configurations are up to date.'
                  : 'Please fill in your remaining medical details below to enable accurate AI seizure risk telemetry, automated SOS dispatch, and verified physician oversight.'}
              </p>

              {/* Missing Fields Checklist */}
              {missingFields.length > 0 && (
                <div className="missing-fields-container">
                  <span className="missing-fields-lead">Missing to Complete:</span>
                  <div className="missing-fields-pills">
                    {missingFields.map((field) => (
                      <button
                        key={field.id}
                        type="button"
                        className="missing-field-btn"
                        onClick={() => onJumpToField(field)}
                        title={`Click to jump to ${field.label}`}
                      >
                        <Plus size={11} />
                        <span>{field.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dynamic Progress Bar */}
          <div className="completion-progress-track">
            <div
              className="completion-progress-bar"
              style={{
                width: `${percentage}%`,
                background:
                  percentage === 100
                    ? 'linear-gradient(90deg, #16a34a, #22c55e)'
                    : percentage > 60
                    ? 'linear-gradient(90deg, #0284c7, #16a34a)'
                    : 'linear-gradient(90deg, #d97706, #0284c7)',
              }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
