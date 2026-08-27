import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Siren, MapPin, HeartHandshake, CheckCircle2, ExternalLink } from 'lucide-react';
import { connectionsApi, type ConnectedPatient } from '../../api/connections';
import { dashboardApi } from '../../api/dashboard';
import { seizuresApi, type ManualSeizureLogCreate } from '../../api/seizures';
import { lifestyleApi, type SleepLogCreate } from '../../api/lifestyle';
import { emergencyApi, type SosEvent } from '../../api/emergency';
import { useAuth } from '../../hooks/useAuth';
import { getAccurateLocation } from '../../utils/geolocation';
import { NotificationPermissionBanner } from '../../components/shared/NotificationPermissionBanner';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CaretakerHeader } from './components/CaretakerHeader';
import {
  ActivePatientCaretakerHero,
  type CaretakerPatientTabType,
} from './components/ActivePatientCaretakerHero';
import { CaretakerPatientOverview } from './components/CaretakerPatientOverview';
import { CaretakerSeizureHistory } from './components/CaretakerSeizureHistory';
import { CaretakerMedicationsView } from './components/CaretakerMedicationsView';
import { CaretakerEmergencyContacts } from './components/CaretakerEmergencyContacts';
import { CaretakerInvitesQueue } from './components/CaretakerInvitesQueue';
import { LogSeizureModal } from './components/LogSeizureModal';
import { LogSleepModal } from './components/LogSleepModal';
import { EmergencyProtocolOverlay } from '../emergency/components/EmergencyProtocolOverlay';
import './CaretakerWorkspace.css';

/* ────────────────────────────────────────────────────
   Emergency Tone Synthesizer & Browser Autoplay Unlock
   ──────────────────────────────────────────────────── */
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx && typeof window !== 'undefined') {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) {
        sharedAudioCtx = new AudioCtxClass();
      }
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    try {
      if (!sharedAudioCtx) {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtxClass) {
          sharedAudioCtx = new AudioCtxClass();
        }
      }
      if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => { });
      }
    } catch {
      // Ignored
    }
  };
  window.addEventListener('click', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  window.addEventListener('touchstart', unlockAudio, { once: true });
}

function playEmergencyBeep() {
  try {
    const audioCtx = getAudioContext();
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => { });
    }

    const now = audioCtx.currentTime;
    const playTone = (freq: number, offset: number, dur: number) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.35, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.01, now + offset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur);
    };

    // Urgent medical siren pattern
    playTone(950, 0.0, 0.25);
    playTone(1300, 0.3, 0.35);
    playTone(950, 0.7, 0.25);
    playTone(1300, 1.0, 0.45);
  } catch (e) {
    console.warn('Audio alert fallback:', e);
  }
}

let emergencyAlarmInterval: any = null;

function startEmergencyAlarmLoop() {
  if (emergencyAlarmInterval) return;
  playEmergencyBeep();
  emergencyAlarmInterval = setInterval(() => {
    playEmergencyBeep();
  }, 1800);
}

function stopEmergencyAlarmLoop() {
  if (emergencyAlarmInterval) {
    clearInterval(emergencyAlarmInterval);
    emergencyAlarmInterval = null;
  }
  if (sharedAudioCtx) {
    try {
      sharedAudioCtx.close().catch(() => { });
    } catch { }
    sharedAudioCtx = null;
  }
}

// Persistent tracking of acknowledged SOS events
const dismissedSet = new Set<number>();
try {
  if (typeof window !== 'undefined') {
    const cached = sessionStorage.getItem('epicare_dismissed_sos');
    if (cached) {
      JSON.parse(cached).forEach((id: number) => dismissedSet.add(id));
    }
  }
} catch { }

function isSosDismissed(id: number): boolean {
  return dismissedSet.has(id);
}

function markSosDismissed(id: number) {
  dismissedSet.add(id);
  try {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('epicare_dismissed_sos', JSON.stringify(Array.from(dismissedSet)));
    }
  } catch { }
}

/* ────────────────────────────────────────────────────
   Caretaker Clinical Console — Main Orchestrator
   ──────────────────────────────────────────────────── */

export function CaretakerWorkspace() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Navigation & Modals
  const [patientTab, setPatientTab] = useState<CaretakerPatientTabType>('OVERVIEW');
  const [logSeizureModalOpen, setLogSeizureModalOpen] = useState(false);
  const [logSleepModalOpen, setLogSleepModalOpen] = useState(false);
  const [confirmSosDialogOpen, setConfirmSosDialogOpen] = useState(false);
  const [sosOverlayOpen, setSosOverlayOpen] = useState(false);
  const [activeEmergencyAlert, setActiveEmergencyAlert] = useState<SosEvent | null>(null);

  // Clean up alarm if component unmounts
  useEffect(() => {
    return () => {
      stopEmergencyAlarmLoop();
    };
  }, []);

  // ── Queries ──
  const { data: pendingInvites = [] } = useQuery({
    queryKey: ['caretaker', 'pending-invites'],
    queryFn: connectionsApi.getCaretakerPendingInvites,
  });

  const { data: patients = [] } = useQuery({
    queryKey: ['caretaker', 'patients'],
    queryFn: connectionsApi.getCaretakerPatients,
  });

  // Resolve active patient from URL search param
  const paramPatientId = searchParams.get('patient_id')
    ? Number(searchParams.get('patient_id'))
    : null;

  const activePatient: ConnectedPatient | undefined =
    patients.find((p: ConnectedPatient) => p.patient?.id === paramPatientId) || patients[0];

  const targetPatientUserId = activePatient?.patient?.id;

  // Sync default patient selection to URL if not set
  useEffect(() => {
    if (patients.length > 0 && !searchParams.get('patient_id') && activePatient?.patient?.id) {
      setSearchParams({ patient_id: String(activePatient.patient.id) }, { replace: true });
    }
  }, [patients, searchParams, activePatient, setSearchParams]);

  // Real-time polling for active SOS emergency triggers (every 3s)
  const { data: recentSosData } = useQuery({
    queryKey: ['caretaker', 'live-sos-events', targetPatientUserId],
    queryFn: () => emergencyApi.getSOSEvents({ limit: 1, patient_user_id: targetPatientUserId }),
    enabled: !!targetPatientUserId,
    refetchInterval: 3000,
  });

  useEffect(() => {
    if (recentSosData?.items?.length) {
      const latest = recentSosData.items[0];
      const triggeredTime = new Date(latest.triggered_at).getTime();
      const now = Date.now();
      // If triggered within the last 15 minutes and not dismissed
      if (now - triggeredTime < 15 * 60 * 1000 && !isSosDismissed(latest.id)) {
        if (!activeEmergencyAlert || activeEmergencyAlert.id !== latest.id) {
          setActiveEmergencyAlert(latest);
          startEmergencyAlarmLoop();
        }
      } else if (activeEmergencyAlert) {
        setActiveEmergencyAlert(null);
        stopEmergencyAlarmLoop();
      }
    } else if (activeEmergencyAlert) {
      setActiveEmergencyAlert(null);
      stopEmergencyAlarmLoop();
    }
  }, [recentSosData, activeEmergencyAlert]);

  const handleAcknowledgeAlert = () => {
    if (activeEmergencyAlert) {
      markSosDismissed(activeEmergencyAlert.id);
      setActiveEmergencyAlert(null);
    }
    stopEmergencyAlarmLoop();
  };

  // Telemetry Stats Query
  const { data: patientStats, isLoading: statsLoading } = useQuery({
    queryKey: ['caretaker', 'patient-stats', targetPatientUserId],
    queryFn: () => dashboardApi.getStats({ patient_user_id: targetPatientUserId }),
    enabled: !!targetPatientUserId,
  });

  // Seizures Count Query (for tab badge)
  const { data: seizuresCountData = [] } = useQuery({
    queryKey: ['seizures', 'caretaker-list', targetPatientUserId],
    queryFn: () => seizuresApi.getManualLogs({ patient_user_id: targetPatientUserId, limit: 50 }),
    enabled: !!targetPatientUserId,
  });

  // ── Mutations ──
  const approveMutation = useMutation({
    mutationFn: (connectionId: number) => connectionsApi.approveCaretakerInvite(connectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['caretaker'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (connectionId: number) => connectionsApi.disconnectCaretaker(connectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['caretaker'] });
    },
  });

  const logSeizureMutation = useMutation({
    mutationFn: (data: ManualSeizureLogCreate) =>
      seizuresApi.logManualSeizure(data, { patient_user_id: targetPatientUserId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seizures'] });
      queryClient.invalidateQueries({ queryKey: ['caretaker', 'patient-stats'] });
      setLogSeizureModalOpen(false);
    },
  });

  const logSleepMutation = useMutation({
    mutationFn: (data: SleepLogCreate) =>
      lifestyleApi.logSleep(data, { patient_user_id: targetPatientUserId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lifestyle'] });
      queryClient.invalidateQueries({ queryKey: ['caretaker', 'patient-stats'] });
      setLogSleepModalOpen(false);
    },
  });

  const triggerSosMutation = useMutation({
    mutationFn: async () => {
      const geo = await getAccurateLocation();
      return emergencyApi.triggerSOS({
        latitude: geo.latitude,
        longitude: geo.longitude,
        location_available: geo.location_available,
        patient_user_id: targetPatientUserId,
      });
    },
    onSuccess: () => {
      setSosOverlayOpen(true);
      queryClient.invalidateQueries({ queryKey: ['caretaker', 'live-sos-events'] });
    },
  });

  return (
    <div className="caretaker-workspace" role="region" aria-label="Caregiver Clinical Console">
      {/* ── 1. Top Clinical Console Header ── */}
      <CaretakerHeader
        user={user}
        totalPatients={patients.length}
        pendingInvitesCount={pendingInvites.length}
      />

      {/* Push Notification Banner */}
      <NotificationPermissionBanner />

      {/* ── 2. Real-Time Live Emergency SOS Banner ── */}
      {activeEmergencyAlert && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="live-sos-banner"
          role="alert"
        >
          <div className="live-sos-info">
            <div className="live-sos-icon-box">
              <Siren size={24} className="sos-pulse-icon" />
            </div>
            <div>
              <div className="live-sos-title">
                🚨 ACTIVE SEIZURE EMERGENCY: {activePatient?.patient?.full_name || 'Patient'}
              </div>
              <div className="live-sos-time">
                Triggered at {new Date(activeEmergencyAlert.triggered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · Live GPS Location Available
              </div>
            </div>
          </div>

          <div className="live-sos-actions">
            {activeEmergencyAlert.latitude && activeEmergencyAlert.longitude && (
              <button
                type="button"
                className="btn btn-sm btn-maps"
                onClick={() => {
                  window.open(`https://maps.google.com/?q=${activeEmergencyAlert.latitude},${activeEmergencyAlert.longitude}`, '_blank');
                  handleAcknowledgeAlert();
                }}
              >
                <MapPin size={14} />
                <span>Open Google Maps</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-acknowledge"
              onClick={handleAcknowledgeAlert}
            >
              Acknowledge Alert
            </button>
          </div>
        </motion.div>
      )}

      {/* ── 3. Pending Patient Invitations Queue ── */}
      <CaretakerInvitesQueue
        invites={pendingInvites}
        onApprove={(id) => approveMutation.mutate(id)}
        onReject={(id) => rejectMutation.mutate(id)}
        isApproving={approveMutation.isPending}
        isRejecting={rejectMutation.isPending}
      />

      {/* ── 4. Active Patient Clinical Focus Workspace (Full Width) ── */}
      <main className="caretaker-active-patient-container" aria-label="Selected Patient Care Hub">
        {activePatient ? (
          <>
            {/* Active Patient Hero & Navigation Switcher */}
            <ActivePatientCaretakerHero
              patient={activePatient}
              activeTab={patientTab}
              onTabChange={setPatientTab}
              seizuresCount={Array.isArray(seizuresCountData) ? seizuresCountData.length : 0}
            />

            {/* ── TAB 1: OVERVIEW & VITALS ── */}
            {patientTab === 'OVERVIEW' && (
              <motion.div
                key="tab-overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
              >
                <CaretakerPatientOverview
                  patient={activePatient}
                  stats={patientStats}
                  statsLoading={statsLoading}
                  onOpenLogSeizureModal={() => setLogSeizureModalOpen(true)}
                  onOpenLogSleepModal={() => setLogSleepModalOpen(true)}
                  onTriggerSos={() => setConfirmSosDialogOpen(true)}
                  isSosPending={triggerSosMutation.isPending}
                />
              </motion.div>
            )}

            {/* ── TAB 2: SEIZURE LOGS & HISTORY ── */}
            {patientTab === 'SEIZURES' && (
              <motion.div
                key="tab-seizures"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
              >
                <CaretakerSeizureHistory
                  patient={activePatient}
                  onOpenLogSeizureModal={() => setLogSeizureModalOpen(true)}
                />
              </motion.div>
            )}

            {/* ── TAB 3: MEDICATION REGIMEN ── */}
            {patientTab === 'MEDICATIONS' && (
              <motion.div
                key="tab-medications"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
              >
                <CaretakerMedicationsView patient={activePatient} />
              </motion.div>
            )}

            {/* ── TAB 4: EMERGENCY PROTOCOL ── */}
            {patientTab === 'EMERGENCY' && (
              <motion.div
                key="tab-emergency"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
              >
                <CaretakerEmergencyContacts
                  patient={activePatient}
                  onTriggerSos={() => setConfirmSosDialogOpen(true)}
                  isSosPending={triggerSosMutation.isPending}
                />
              </motion.div>
            )}
          </>
        ) : (
          <div className="glass-card caretaker-no-patient-card">
            <HeartHandshake size={56} className="no-patient-icon" />
            <h3>No Designated Patients Yet</h3>
            <p>
              When a patient connects with your authorized caregiver account, their clinical telemetry and proxy assistance tools will appear here.
            </p>
          </div>
        )}
      </main>

      {/* ── Modals & Overlays ── */}
      {activePatient && (
        <>
          <LogSeizureModal
            isOpen={logSeizureModalOpen}
            onClose={() => setLogSeizureModalOpen(false)}
            patient={activePatient}
            onSubmit={(data) => logSeizureMutation.mutate(data)}
            isLoading={logSeizureMutation.isPending}
          />

          <LogSleepModal
            isOpen={logSleepModalOpen}
            onClose={() => setLogSleepModalOpen(false)}
            patient={activePatient}
            onSubmit={(data) => logSleepMutation.mutate(data)}
            isLoading={logSleepMutation.isPending}
          />

          <ConfirmDialog
            isOpen={confirmSosDialogOpen}
            title={`Trigger Emergency SOS for ${activePatient.patient?.full_name}?`}
            description={`Are you sure you want to broadcast an emergency SOS on behalf of ${activePatient.patient?.full_name}? This will immediately capture current GPS coordinates, notify designated emergency contacts via SMS, and alert medical supervisors.`}
            confirmText="🚨 Yes, Broadcast SOS"
            cancelText="Cancel"
            variant="danger"
            isLoading={triggerSosMutation.isPending}
            loadingText="Broadcasting SOS..."
            onConfirm={() => {
              setConfirmSosDialogOpen(false);
              triggerSosMutation.mutate();
            }}
            onClose={() => setConfirmSosDialogOpen(false)}
          />
        </>
      )}

      {/* ── High-Priority Real-Time Emergency SOS Modal Popup ── */}
      {activeEmergencyAlert && (
        <div className="emergency-alert-overlay" role="dialog" aria-modal="true" aria-labelledby="sos-alert-title">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="emergency-alert-card"
          >
            <div className="emergency-alert-header">
              <h2 id="sos-alert-title">
                <Siren size={28} className="animate-bounce" />
                <span>CRITICAL SEIZURE ALERT</span>
              </h2>
              <p className="emergency-alert-subtitle">
                {activePatient?.patient?.full_name || 'Designated Patient'} triggered an Emergency SOS!
              </p>
            </div>

            <div className="emergency-alert-body">
              <div className="emergency-alert-meta-box">
                <div>
                  <span className="meta-box-label">Patient Account:</span>
                  <div className="meta-box-val">{activePatient?.patient?.full_name}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span className="meta-box-label">Time of Trigger:</span>
                  <div className="meta-box-val red">
                    {new Date(activeEmergencyAlert.triggered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </div>
                </div>
              </div>

              {activeEmergencyAlert.latitude && activeEmergencyAlert.longitude ? (
                <div className="emergency-location-box">
                  <div className="emergency-location-content">
                    <div className="location-tag-info">
                      <MapPin size={20} color="#dc2626" />
                      <div>
                        <div className="location-tag-title">Patient Live Location Tagged</div>
                        <div className="location-tag-sub">
                          Instant 1-tap turn-by-turn navigation
                        </div>
                      </div>
                    </div>
                    <a
                      href={`https://maps.google.com/?q=${activeEmergencyAlert.latitude},${activeEmergencyAlert.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-open-map"
                    >
                      <span>Open Live Map</span>
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="emergency-location-box unavail">
                  Location was not available or disabled on patient device at time of trigger.
                </div>
              )}

              <div className="emergency-first-aid-box">
                <div className="first-aid-header-label">
                  🛡️ EPILEPSY FIRST-AID PROTOCOL:
                </div>
                <ul className="first-aid-bullets">
                  <li>Ease the patient gently onto their side (recovery position) to keep airway clear.</li>
                  <li>Clear all sharp, hard, or dangerous objects away from them.</li>
                  <li>Do NOT restrain movement and do NOT place anything in their mouth.</li>
                  <li>If seizure lasts longer than 5 minutes, immediately call local emergency services.</li>
                </ul>
              </div>

              <div className="emergency-alert-footer">
                <button
                  type="button"
                  className="btn-emergency-ack"
                  onClick={handleAcknowledgeAlert}
                >
                  <CheckCircle2 size={18} />
                  <span>I Acknowledge &amp; Am Responding to this Seizure</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {sosOverlayOpen && (
        <EmergencyProtocolOverlay contacts={[]} onDeactivate={() => setSosOverlayOpen(false)} />
      )}
    </div>
  );
}

