import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Users } from 'lucide-react';
import { connectionsApi, type ConnectedPatient } from '../../api/connections';
import { usersApi } from '../../api/users';
import { dashboardApi } from '../../api/dashboard';
import { medicationsApi, type MedicationCreate } from '../../api/medications';
import { eegApi } from '../../api/eeg';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../providers/ToastProvider';
import { NotificationPermissionBanner } from '../../components/shared/NotificationPermissionBanner';
import { EEGAnalysisDetail } from '../eeg/components/EEGAnalysisDetail';

// Modular Doctor Clinical Components
import { DoctorHeader } from './components/DoctorHeader';
import { PendingRequestsQueue } from './components/PendingRequestsQueue';
import { ActivePatientHero, type DoctorPatientTabType } from './components/ActivePatientHero';
import { PatientVitalsTelemetry } from './components/PatientVitalsTelemetry';
import { PatientAEDRegimen } from './components/PatientAEDRegimen';
import { PatientEEGDiagnostics } from './components/PatientEEGDiagnostics';
import { ClinicalDocumentsHub } from './components/ClinicalDocumentsHub';
import { PrescribeMedicationModal } from './components/PrescribeMedicationModal';
import { UploadEEGModal } from './components/UploadEEGModal';
import './DoctorWorkspace.css';

/* ─────────────────────────────────────────────────────────────
   Doctor Clinical Workspace — Neurologist Clinical Suite
   ───────────────────────────────────────────────────────────── */

export function DoctorWorkspace() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  // State
  const [patientTab, setPatientTab] = useState<DoctorPatientTabType>('OVERVIEW');
  const [prescribeModalOpen, setPrescribeModalOpen] = useState(false);
  const [uploadEEGModalOpen, setUploadEEGModalOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [prescribeError, setPrescribeError] = useState('');

  // 1. Doctor Profile & Verification Status
  const { data: doctorProfile } = useQuery({
    queryKey: ['doctor', 'my-profile'],
    queryFn: usersApi.getDoctorProfile,
  });

  const isVerified = doctorProfile?.is_pmdc_verified ?? true;

  // 2. Pending Connection Requests Queue
  const { data: pendingRequests = [] } = useQuery({
    queryKey: ['doctor', 'pending-requests'],
    queryFn: connectionsApi.getDoctorPendingRequests,
  });

  // 3. Connected Patients Cohort
  const { data: patients = [] } = useQuery({
    queryKey: ['doctor', 'patients'],
    queryFn: connectionsApi.getDoctorPatients,
  });

  // Active Patient Resolution (Synced with URL searchParam from AppShell sidebar or defaults to first)
  const urlPatientId = searchParams.get('patient_id') ? Number(searchParams.get('patient_id')) : null;
  const activePatient =
    (urlPatientId ? patients.find((p: ConnectedPatient) => p.patient?.id === urlPatientId) : null) ||
    patients[0];
  const targetPatientUserId = activePatient?.patient?.id;

  // 4. Active Patient Longitudinal Vitals & Telemetry
  const { data: patientStats, isLoading: statsLoading } = useQuery({
    queryKey: ['doctor', 'patient-stats', targetPatientUserId],
    queryFn: () => dashboardApi.getStats({ patient_user_id: targetPatientUserId }),
    enabled: !!targetPatientUserId,
  });

  // 5. Active Patient Diagnostic EEG Sessions
  const { data: patientEEGs, isLoading: eegsLoading } = useQuery({
    queryKey: ['doctor', 'patient-eegs', targetPatientUserId],
    queryFn: () => eegApi.listSessions({ limit: 50, patient_user_id: targetPatientUserId }),
    enabled: !!targetPatientUserId,
  });

  // 6. Active Patient Prescribed Medications
  const { data: patientMeds, isLoading: medsLoading } = useQuery({
    queryKey: ['doctor', 'patient-meds', targetPatientUserId],
    queryFn: () => medicationsApi.getMedications({ limit: 50, patient_user_id: targetPatientUserId }),
    enabled: !!targetPatientUserId,
  });

  // ── Mutations ──

  // Connection Mutations
  const approveMutation = useMutation({
    mutationFn: (connectionId: number) => connectionsApi.approveDoctorRequest(connectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor'] });
      toast.success('Patient connection request approved.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to approve patient request.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (connectionId: number) => connectionsApi.disconnectDoctor(connectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor'] });
      toast.info('Patient connection request declined.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to decline patient request.');
    },
  });

  // Prescribe Medication Mutation
  const prescribeMutation = useMutation({
    mutationFn: (data: MedicationCreate) =>
      medicationsApi.createMedication(data, { patient_user_id: targetPatientUserId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medications'] });
      queryClient.invalidateQueries({ queryKey: ['doctor'] });
      setPrescribeModalOpen(false);
      toast.success('Antiepileptic prescription registered successfully.');
    },
    onError: (err: any) => {
      setPrescribeError(err.response?.data?.detail || err.message || 'Failed to register prescription.');
    },
  });

  // EEG Session Visibility Toggle Mutation
  const visibilityMutation = useMutation({
    mutationFn: ({ sessionId, isShared }: { sessionId: number; isShared: boolean }) =>
      eegApi.updateVisibility(sessionId, isShared),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'patient-eegs', targetPatientUserId] });
      toast.success(
        variables.isShared
          ? 'EEG recording is now shared with the patient.'
          : 'EEG recording set to private clinical review.'
      );
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to update EEG visibility.');
    },
  });

  return (
    <div className="doctor-workspace">
      {/* ── Push Notification Permission Prompt ── */}
      <NotificationPermissionBanner />

      {/* ── 1. Top Clinical Identity Header & Counters ── */}
      <DoctorHeader
        user={user}
        isVerified={isVerified}
        doctorProfile={doctorProfile}
        totalPatients={patients.length}
        pendingRequestsCount={pendingRequests.length}
        totalEEGsCount={patientEEGs?.items?.length || 0}
        totalMedsCount={patientMeds?.items?.length || 0}
      />

      {/* ── 2. Pending Requests Notification Queue ── */}
      <PendingRequestsQueue
        pendingRequests={pendingRequests}
        onApprove={(id) => approveMutation.mutate(id)}
        onReject={(id) => rejectMutation.mutate(id)}
        isApproving={approveMutation.isPending}
        isRejecting={rejectMutation.isPending}
      />

      {/* ── 3. Active Patient Clinical Focus Workspace (Full Width) ── */}
      <main className="doctor-active-patient-container" aria-label="Selected Patient Workspace">
        {activePatient ? (
          <>
            {/* Active Patient Hero & Navigation Switcher */}
            <ActivePatientHero
              patient={activePatient}
              activeTab={patientTab}
              onTabChange={setPatientTab}
              eegSessionsCount={patientEEGs?.items?.length || 0}
            />

            {/* ── TAB 1: OVERVIEW & LONGITUDINAL VITALS ── */}
            {patientTab === 'OVERVIEW' && (
              <motion.div
                key="tab-overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6, 24px)' }}
              >
                <PatientVitalsTelemetry stats={patientStats} isLoading={statsLoading} />

                <PatientAEDRegimen
                  medications={patientMeds?.items || []}
                  patientName={activePatient.patient?.full_name || 'Patient'}
                  currentUser={user}
                  onOpenPrescribeModal={() => {
                    setPrescribeError('');
                    setPrescribeModalOpen(true);
                  }}
                  isLoading={medsLoading}
                  isVerified={isVerified}
                />
              </motion.div>
            )}

            {/* ── TAB 2: DIAGNOSTIC EEG & ML SPECTROGRAMS ── */}
              {patientTab === 'EEG' && (
                <motion.div
                  key="tab-eeg"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <PatientEEGDiagnostics
                    sessions={patientEEGs?.items || []}
                    patientName={activePatient.patient?.full_name || 'Patient'}
                    currentUser={user}
                    onOpenUploadModal={() => setUploadEEGModalOpen(true)}
                    onSelectSession={(id) => setSelectedSessionId(id)}
                    onToggleVisibility={(sessionId, isShared) =>
                      visibilityMutation.mutate({ sessionId, isShared: !isShared })
                    }
                    isTogglingVisibility={visibilityMutation.isPending}
                    isLoading={eegsLoading}
                    isVerified={isVerified}
                  />
                </motion.div>
              )}

              {/* ── TAB 3: MEDICAL RECORDS & CLINICAL REPORTS ── */}
              {patientTab === 'RECORDS' && (
                <motion.div
                  key="tab-records"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <ClinicalDocumentsHub
                    patientId={targetPatientUserId!}
                    patientName={activePatient.patient?.full_name || 'Patient'}
                    isDoctorView={true}
                    doctorId={user?.id}
                  />
                </motion.div>
              )}
            </>
          ) : (
            <div
              className="glass-card"
              style={{
                padding: 'var(--space-12, 48px)',
                textAlign: 'center',
                color: 'var(--color-text-muted)',
              }}
            >
              <Users size={48} style={{ margin: '0 auto var(--space-3, 12px)', opacity: 0.3 }} />
              <h3 style={{ margin: '0 0 6px', color: '#1e3d2b' }}>No Connected Patients</h3>
              <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>
                When patients connect with your PMDC profile, their medical history, EEG spectrograms, and medications will appear here.
              </p>
            </div>
          )}
        </main>

      {/* ── Prescribe AED Regimen Modal ── */}
      <PrescribeMedicationModal
        isOpen={prescribeModalOpen}
        onClose={() => {
          setPrescribeModalOpen(false);
          setPrescribeError('');
        }}
        patientName={activePatient?.patient?.full_name || 'Patient'}
        onPrescribe={(data) => prescribeMutation.mutate(data)}
        isPending={prescribeMutation.isPending}
        errorMessage={prescribeError}
      />

      {/* ── Diagnostic EEG Upload Modal ── */}
      <UploadEEGModal
        isOpen={uploadEEGModalOpen}
        onClose={() => setUploadEEGModalOpen(false)}
        patientUserId={targetPatientUserId}
        patientName={activePatient?.patient?.full_name || 'Patient'}
        onUploadSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['doctor', 'patient-eegs'] });
          toast.success('EEG recording uploaded successfully.');
        }}
      />

      {/* ── ML Spectrogram Analysis Modal ── */}
      {selectedSessionId !== null && (
        <EEGAnalysisDetail
          sessionId={selectedSessionId}
          onClose={() => setSelectedSessionId(null)}
        />
      )}
    </div>
  );
}
