import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Siren,
  Phone,
  User,
  ShieldAlert,
  HeartHandshake,
} from 'lucide-react';
import { emergencyApi, type EmergencyContact } from '../../../api/emergency';
import type { ConnectedPatient } from '../../../api/connections';

interface CaretakerEmergencyContactsProps {
  patient: ConnectedPatient;
  onTriggerSos: () => void;
  isSosPending?: boolean;
}

export const CaretakerEmergencyContacts: React.FC<CaretakerEmergencyContactsProps> = ({
  patient,
  onTriggerSos,
  isSosPending = false,
}) => {
  const patientUserId = patient.patient?.id;
  const canProxy = patient.can_proxy ?? false;

  const { data: contactsData, isLoading } = useQuery({
    queryKey: ['emergency', 'contacts', patientUserId],
    queryFn: () => emergencyApi.getContacts({ patient_user_id: patientUserId }),
    enabled: !!patientUserId,
  });

  const contacts: EmergencyContact[] = Array.isArray(contactsData) ? contactsData : [];

  return (
    <section className="glass-card caretaker-tab-content-card" aria-label="Emergency Protocol & Contacts">
      <div className="tab-card-header">
        <div>
          <h3 className="tab-card-title">Emergency Response &amp; Rapid Dispatch Protocol</h3>
          <p className="tab-card-subtitle">
            Emergency contacts, GPS telemetry dispatch, and first responder guidelines for <strong>{patient.patient?.full_name}</strong>.
          </p>
        </div>
      </div>

      {/* ── Emergency Action Dispatch Banner ── */}
      <div className="emergency-dispatch-banner">
        <div className="dispatch-info">
          <div className="dispatch-icon-box">
            <Siren size={24} className="sos-pulse-icon" />
          </div>
          <div>
            <h4 className="dispatch-title">Immediate Caregiver Emergency Broadcast</h4>
            <p className="dispatch-desc">
              Triggering SOS immediately captures current GPS coordinates, notifies all verified emergency contacts via SMS, and logs an urgent alert for managing doctors.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-lg caretaker-sos-trigger-btn"
          onClick={onTriggerSos}
          disabled={!canProxy || isSosPending}
          title={!canProxy ? 'Disabled: Patient proxy permissions required' : 'Trigger SOS Alert'}
        >
          <Siren size={20} className="sos-pulse-icon" />
          <span>{isSosPending ? 'Broadcasting Alert...' : 'TRIGGER EMERGENCY SOS'}</span>
        </button>
      </div>

      {/* ── Emergency Contacts List ── */}
      <div className="emergency-contacts-section">
        <h4 className="contacts-section-title">
          <Phone size={16} />
          <span>Designated Emergency Contacts ({contacts.length})</span>
        </h4>

        {isLoading ? (
          <div className="skeleton-list">
            {[1, 2].map((i) => (
              <div key={i} className="skeleton" style={{ height: '60px', borderRadius: '12px' }} />
            ))}
          </div>
        ) : contacts.length === 0 ? (
          <div className="empty-state-container">
            <ShieldAlert size={36} className="empty-state-icon" />
            <h4>No Emergency Contacts Listed</h4>
            <p>
              {patient.patient?.full_name} has not configured emergency phone numbers in their emergency settings yet.
            </p>
          </div>
        ) : (
          <div className="contacts-grid">
            {contacts.map((c: EmergencyContact) => (
              <div key={c.id} className="contact-card">
                <div className="contact-icon-box">
                  <User size={18} />
                </div>
                <div className="contact-details">
                  <div className="contact-name-row">
                    <span className="contact-name">{c.name}</span>
                    {c.is_primary && <span className="primary-tag">Primary</span>}
                  </div>
                  <span className="contact-rel">{c.relationship}</span>
                  <a href={`tel:${c.phone_number}`} className="contact-phone-link">
                    <Phone size={12} />
                    <span>{c.phone_number}</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Seizure First Aid Quick Reference ── */}
      <div className="seizure-first-aid-box">
        <h4 className="first-aid-title">
          <HeartHandshake size={16} />
          <span>Seizure First Aid Guidelines (Caregiver Protocol)</span>
        </h4>
        <div className="first-aid-grid">
          <div className="first-aid-step">
            <span className="step-num">1</span>
            <div>
              <strong>Time the Seizure</strong>
              <p>Note the start and end time. If the seizure lasts longer than 5 minutes, call emergency services immediately.</p>
            </div>
          </div>
          <div className="first-aid-step">
            <span className="step-num">2</span>
            <div>
              <strong>Keep Patient Safe</strong>
              <p>Cushion head, loosen tight clothing, clear sharp objects. Never put anything into their mouth or restrain movements.</p>
            </div>
          </div>
          <div className="first-aid-step">
            <span className="step-num">3</span>
            <div>
              <strong>Turn on Side (Recovery Position)</strong>
              <p>Once convulsions subside, roll gently onto side to keep airway clear and prevent aspiration.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
