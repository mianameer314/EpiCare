import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HeartHandshake } from 'lucide-react';
import { connectionsApi, type ConnectedPatient } from '../../api/connections';
import { dashboardApi } from '../../api/dashboard';
import { seizuresApi, type ManualSeizureLogCreate } from '../../api/seizures';
import { lifestyleApi, type SleepLogCreate } from '../../api/lifestyle';
import { emergencyApi } from '../../api/emergency';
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

      {sosOverlayOpen && (
        <EmergencyProtocolOverlay contacts={[]} onDeactivate={() => setSosOverlayOpen(false)} />
      )}
    </div>
  );
}

