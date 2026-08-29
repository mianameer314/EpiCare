import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Pill,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Search,
  Check,
  Bell,
  Sun,
  Moon,
  Sunrise,
  ShieldAlert,
  Info,
  ListFilter,
  X,
  Stethoscope,
  Activity,
  Award,
  Sparkles,
  User,
  Eye,
  FileText,
  Filter,
  ChevronRight,
} from 'lucide-react';
import {
  medicationsApi,
  type Medication,
  type MedicationCreate,
  type TodayScheduleSlot,
  type MedicationLog,
} from '../../api/medications';
import { useToast } from '../../providers/ToastProvider';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Pagination } from '../../components/ui/Pagination';
import './MedicationsPage.css';

/* ────────────────────────────────────────────────────
   Epilepsy Medications & Daily Adherence Center
   Built for patient empowerment, live calculated daily dosing
   reminders from DB, doctor prescriber linking, search, and
   clinical missed-dose safety protocols.
   ──────────────────────────────────────────────────── */

type MedsTab = 'schedule' | 'prescriptions' | 'history';

function isSelfReported(name?: string | null): boolean {
  if (!name) return true;
  return /self[- ]?reported|patient|unspecified/i.test(name.trim());
}

function formatDoctorName(name?: string | null): string {
  if (!name || isSelfReported(name)) return 'Self-Reported';
  const trimmed = name.trim();
  // Strip duplicate prefixes like 'Dr. Dr ameer' -> 'Dr. Ameer'
  const stripped = trimmed.replace(/^(dr\.?\s*)+/i, '');
  return `Dr. ${stripped}`;
}

const PRESETS = [
  { name: 'Levetiracetam', brand_name: 'Keppra', generic_name: 'Levetiracetam', dosage: '500mg', frequency: 'Twice daily (BID)', intake_timing: 'After meals with water', notes: 'First-line therapy for focal and generalized seizures.' },
  { name: 'Lamotrigine', brand_name: 'Lamictal', generic_name: 'Lamotrigine', dosage: '100mg', frequency: 'Twice daily (BID)', intake_timing: '12-hour regular interval', notes: 'Maintain strict 12-hour intervals. Report any skin rashes.' },
  { name: 'Sodium Valproate', brand_name: 'Epilim', generic_name: 'Valproic Acid', dosage: '300mg', frequency: 'Twice daily (BID)', intake_timing: 'With or after food', notes: 'Take with food to minimize gastric irritation.' },
  { name: 'Carbamazepine', brand_name: 'Tegretol', generic_name: 'Carbamazepine', dosage: '200mg', frequency: 'Twice daily (BID)', intake_timing: 'During or after meals', notes: 'Consistent dosing. Avoid grapefruit juice.' },
  { name: 'Topiramate', brand_name: 'Topamax', generic_name: 'Topiramate', dosage: '50mg', frequency: 'Once daily (Night)', intake_timing: 'Before bedtime', notes: 'Drink plenty of fluids throughout the day.' },
  { name: 'Clobazam', brand_name: 'Frisium', generic_name: 'Clobazam', dosage: '10mg', frequency: 'Once daily (Night)', intake_timing: 'At bedtime', notes: 'Adjunctive nocturnal seizure prevention.' },
];

const MEDS_PER_PAGE = 6;
const LOGS_PER_PAGE = 8;

export function MedicationsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<MedsTab>('schedule');
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<'all' | 'morning' | 'afternoon' | 'night'>('all');
  const [medsPage, setMedsPage] = useState(1);
  const [logsPage, setLogsPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [medToDelete, setMedToDelete] = useState<{ id: number; name: string } | null>(null);
  const [missedProtocolOpen, setMissedProtocolOpen] = useState(false);
  const [loggedSlotIds, setLoggedSlotIds] = useState<Set<string>>(new Set());
  const [selectedLog, setSelectedLog] = useState<MedicationLog | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyDatePreset, setHistoryDatePreset] = useState<'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM'>('ALL');
  const [historyCustomDate, setHistoryCustomDate] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'TAKEN' | 'MISSED' | 'SKIPPED'>('ALL');
  const toast = useToast();

  // Form State
  const [formData, setFormData] = useState<MedicationCreate>({
    name: '',
    generic_name: '',
    brand_name: '',
    dosage: '500mg',
    frequency: 'Twice daily (BID)',
    intake_timing: 'With water after food',
    start_date: new Date().toISOString().split('T')[0],
    notes: '',
    is_active: true,
  });

  // Queries from PostgreSQL Backend
  const { data: medsData, isLoading: medsLoading } = useQuery({
    queryKey: ['medications', 'list', searchQuery],
    queryFn: () => medicationsApi.getMedications({ is_active: true, search: searchQuery || undefined }),
  });

  const { data: dailySlots = [], isLoading: slotsLoading } = useQuery({
    queryKey: ['medications', 'daily-schedule'],
    queryFn: () => medicationsApi.getDailySchedule(),
  });

  const { data: adherenceStats } = useQuery({
    queryKey: ['medications', 'adherence-stats'],
    queryFn: () => medicationsApi.getAdherenceStats(),
  });

  const { data: logsData, isLoading: logsLoading } = useQuery({
    queryKey: ['medications', 'logs'],
    queryFn: () => medicationsApi.getLogs({ limit: 200 }),
  });

  const medications = medsData?.items || [];
  const logs = logsData?.items || [];

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: MedicationCreate) => medicationsApi.createMedication(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      closeModal();
      toast.success('Prescription saved to database and live schedules generated.');
    },
    onError: (err: any) => {
      setFormError(err.message || 'Failed to add medication prescription.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => medicationsApi.deleteMedication(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      setMedToDelete(null);
      toast.info('Prescription removed.');
    },
  });

  const logDoseMutation = useMutation({
    mutationFn: ({ medId, timeWindow }: { medId: number; slotId: string; timeWindow?: string }) =>
      medicationsApi.logMedicationDose(medId, { status: 'TAKEN', time_window: timeWindow }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['medications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });

      // Mark this specific slot ID as locally logged for immediate UI feedback
      setLoggedSlotIds(prev => new Set(prev).add(variables.slotId));

      toast.success('Dose recorded as taken! Daily adherence updated.');
    },
  });

  // Filtered Daily Schedule Slots
  const morningSlots = dailySlots.filter(s => s.time_window === 'Morning');
  const afternoonSlots = dailySlots.filter(s => s.time_window === 'Afternoon');
  const nightSlots = dailySlots.filter(s => s.time_window === 'Night');

  // Helper to determine accurate effective status for a slot
  const getSlotEffectiveStatus = (slot: TodayScheduleSlot): 'TAKEN' | 'PENDING' | 'MISSED' => {
    if (loggedSlotIds.has(slot.slot_id) || slot.status === 'TAKEN') return 'TAKEN';

    const currentHour = new Date().getHours();
    if (slot.time_window === 'Morning' && currentHour >= 12) return 'MISSED';
    if (slot.time_window === 'Afternoon' && currentHour >= 18) return 'MISSED';
    if (slot.status === 'MISSED') return 'MISSED';

    return 'PENDING';
  };

  // Determine current active / due window based on real-time local hour
  const currentHour = new Date().getHours();
  // Morning: 05:00 - 11:59 (5-11)
  // Afternoon: 12:00 - 17:59 (12-17)
  // Night: 18:00 - 04:59 (>=18 or <5)
  const isMorningWindowActive = currentHour < 12 && morningSlots.some(s => getSlotEffectiveStatus(s) !== 'TAKEN');
  const isAfternoonWindowActive = currentHour >= 12 && currentHour < 18 && afternoonSlots.some(s => getSlotEffectiveStatus(s) !== 'TAKEN');
  const isNightWindowActive = (currentHour >= 18 || currentHour < 5) && nightSlots.some(s => getSlotEffectiveStatus(s) !== 'TAKEN');

  // Filtered Prescriptions by Time of day
  const filteredMeds = medications.filter(m => {
    if (timeFilter === 'morning') {
      return m.frequency.toLowerCase().includes('bid') ||
        m.frequency.toLowerCase().includes('morning') ||
        m.frequency.toLowerCase().includes('tid');
    }
    if (timeFilter === 'afternoon') {
      return m.frequency.toLowerCase().includes('tid') ||
        m.frequency.toLowerCase().includes('afternoon');
    }
    if (timeFilter === 'night') {
      return m.frequency.toLowerCase().includes('bid') ||
        m.frequency.toLowerCase().includes('night') ||
        m.frequency.toLowerCase().includes('tid') ||
        m.frequency.toLowerCase().includes('bedtime');
    }
    return true;
  });

  // Filtered Adherence Logs for Tab 3
  const filteredLogs = logs.filter((log) => {
    // Search match (name or notes)
    if (historySearch) {
      const q = historySearch.toLowerCase();
      const matchName = (log.medication_name || '').toLowerCase().includes(q);
      const matchNotes = (log.notes || '').toLowerCase().includes(q);
      if (!matchName && !matchNotes) return false;
    }

    // Status filter
    if (historyStatusFilter !== 'ALL' && log.status !== historyStatusFilter) {
      return false;
    }

    // Date range filter
    const logDate = new Date(log.taken_at);
    const now = new Date();

    if (historyDatePreset === 'TODAY') {
      return logDate.toDateString() === now.toDateString();
    } else if (historyDatePreset === '7D') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return logDate >= sevenDaysAgo;
    } else if (historyDatePreset === '30D') {
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return logDate >= thirtyDaysAgo;
    } else if (historyDatePreset === 'CUSTOM' && historyCustomDate) {
      const targetDate = new Date(historyCustomDate);
      return (
        logDate.getFullYear() === targetDate.getFullYear() &&
        logDate.getMonth() === targetDate.getMonth() &&
        logDate.getDate() === targetDate.getDate()
      );
    }

    return true;
  });

  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  const applyPreset = (preset: typeof PRESETS[0]) => {
    if (selectedPreset === preset.name) {
      // If clicking the active preset again -> clear form back to empty
      setSelectedPreset(null);
      setFormData({
        name: '',
        generic_name: '',
        brand_name: '',
        dosage: '',
        frequency: 'Twice daily (BID)',
        intake_timing: '',
        start_date: new Date().toISOString().split('T')[0],
        notes: '',
        is_active: true,
      });
    } else {
      // Fill form with preset data
      setSelectedPreset(preset.name);
      setFormData({
        name: `${preset.name} (${preset.brand_name})`,
        generic_name: preset.generic_name,
        brand_name: preset.brand_name,
        dosage: preset.dosage,
        frequency: preset.frequency,
        intake_timing: preset.intake_timing,
        start_date: new Date().toISOString().split('T')[0],
        notes: preset.notes,
        is_active: true,
      });
    }
  };

  const openAddModal = () => {
    setSelectedPreset(null);
    setFormData({
      name: '',
      generic_name: '',
      brand_name: '',
      dosage: '500mg',
      frequency: 'Twice daily (BID)',
      intake_timing: 'With water after food',
      start_date: new Date().toISOString().split('T')[0],
      notes: '',
      is_active: true,
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Medication name is required.');
      return;
    }
    createMutation.mutate(formData);
  };

  return (
    <div className="medications-page">
      {/* ── Header ── */}
      <div className="medications-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div className="med-header-icon-aura">
            <Pill size={24} />
          </div>
          <div>
            <h1>Medication & Daily Dosing Regimen</h1>
            <p>Track doctor-prescribed antiepileptics (AEDs), live daily intake windows, and adherence safety logs.</p>
          </div>
        </div>

        {/* ── Tab Switcher ── */}
        <div className="meds-tab-switcher glass-panel">
          <button
            className={`meds-tab-btn ${activeTab === 'schedule' ? 'active' : ''}`}
            onClick={() => setActiveTab('schedule')}
          >
            <Clock size={15} />
            <span>Today's Schedule ({dailySlots.length})</span>
          </button>
          <button
            className={`meds-tab-btn ${activeTab === 'prescriptions' ? 'active' : ''}`}
            onClick={() => setActiveTab('prescriptions')}
          >
            <Pill size={15} />
            <span>All Prescriptions ({medications.length})</span>
          </button>
          <button
            className={`meds-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <Calendar size={15} />
            <span>Dose History</span>
          </button>
        </div>
      </div>

      {/* ── Live Metrics from PostgreSQL ── */}
      {/* ── Live Metrics from PostgreSQL & Real-time Slots ── */}
      {(() => {
        const doctorPrescribedCount = medications.filter(m => m.prescribed_by_name && !isSelfReported(m.prescribed_by_name)).length;
        const selfReportedCount = medications.filter(m => !m.prescribed_by_name || isSelfReported(m.prescribed_by_name)).length;
        const prescriberSubtitle = medications.length === 0
          ? 'No Active Prescriptions'
          : doctorPrescribedCount > 0 && selfReportedCount === 0
            ? 'Prescribed by Doctor'
            : doctorPrescribedCount === 0 && selfReportedCount > 0
              ? 'Self-Reported by Patient'
              : `${doctorPrescribedCount} Doctor · ${selfReportedCount} Self-Reported`;

        // Calculate live evaluated doses combining today's slots and DB records
        const todayMissedSlots = dailySlots.filter(s => getSlotEffectiveStatus(s) === 'MISSED').length;
        const dbTaken = adherenceStats?.taken_7d ?? 0;
        const dbTotal = adherenceStats?.total_7d ?? 0;

        const effectiveTaken = dbTaken;
        const effectiveTotal = dbTotal + todayMissedSlots;

        const hasEvaluatedDoses = effectiveTotal > 0 || logs.length > 0;
        const liveAdherencePercent = hasEvaluatedDoses
          ? Math.min(100, Math.max(0, Math.round((effectiveTaken / Math.max(1, effectiveTotal)) * 100)))
          : null;

        const displayAdherenceVal = liveAdherencePercent !== null
          ? `${liveAdherencePercent}%`
          : 'N/A';

        const displayAdherenceSub = liveAdherencePercent === null
          ? 'Status: Pending First Dose'
          : liveAdherencePercent >= 90
            ? 'Status: OPTIMAL'
            : liveAdherencePercent >= 75
              ? 'Status: GOOD'
              : 'Status: AT_RISK';

        const adherenceColor = liveAdherencePercent === null
          ? 'var(--color-text-muted)'
          : liveAdherencePercent >= 80
            ? 'var(--color-success)'
            : liveAdherencePercent >= 60
              ? 'var(--color-warning)'
              : 'var(--color-error)';

        return (
          <div className="meds-metrics-grid">
            <div className="glass-card med-stat-card">
              <div className="stat-icon-aura" style={{ background: 'var(--color-primary-50)', color: 'var(--color-primary)' }}>
                <Pill size={20} />
              </div>
              <div>
                <div className="stat-label">Active Prescriptions</div>
                <div className="stat-val">{adherenceStats?.active_prescriptions_count ?? medications.length} AEDs</div>
                <div className="stat-sub">{prescriberSubtitle}</div>
              </div>
            </div>

            <div className="glass-card med-stat-card">
              <div className="stat-icon-aura" style={{ background: 'rgba(45, 90, 63, 0.1)', color: 'var(--color-primary-dark)' }}>
                <Award size={20} />
              </div>
              <div>
                <div className="stat-label">7-Day Adherence Rate</div>
                <div className="stat-val" style={{ color: adherenceColor }}>
                  {displayAdherenceVal}
                </div>
                <div className="stat-sub">{displayAdherenceSub}</div>
              </div>
            </div>

            <div className="glass-card med-stat-card">
              <div className="stat-icon-aura" style={{ background: 'var(--color-warning-bg)', color: 'var(--color-warning)' }}>
                <Bell size={20} />
              </div>
              <div>
                <div className="stat-label">Next Reminder</div>
                <div className="stat-val">
                  {adherenceStats && adherenceStats.active_prescriptions_count > 0
                    ? adherenceStats.next_reminder_time
                    : 'No Reminders'}
                </div>
                <div className="stat-sub">
                  {adherenceStats && adherenceStats.active_prescriptions_count > 0
                    ? 'Automated FCM Push Ready'
                    : 'Add prescription to set alerts'}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ══════════════════════════════════════════════════
          TAB 1: TODAY'S LIVE DOSING SCHEDULE (DB CALCULATED)
          ══════════════════════════════════════════════════ */}
      {activeTab === 'schedule' && (
        <motion.div
          key="schedule"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}
        >
          {/* ── Unified Missed Dose Clinical Safety Card (Expands in Place) ── */}
          <div className="glass-card missed-dose-safety-bar">
            <div className="missed-dose-header-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'rgba(217, 119, 6, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#d97706',
                  flexShrink: 0,
                }}>
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-main)' }}>
                    Epilepsy Clinical Safety Reminder:
                  </strong>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', margin: '2px 0 0' }}>
                    Missing antiepileptic doses is the leading trigger for breakthrough seizures. Mark your doses as taken promptly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setMissedProtocolOpen(!missedProtocolOpen)}
                style={{ fontSize: '11.5px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 'var(--space-1-5)' }}
              >
                <Info size={13} />
                <span>{missedProtocolOpen ? 'Hide Protocol' : 'Missed Dose Protocol'}</span>
              </button>
            </div>

            {/* Collapsible Guidelines Expanded Directly Inside the Same Card */}
            <AnimatePresence>
              {missedProtocolOpen && (
                <motion.div
                  className="missed-protocol-inner"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  style={{ overflow: 'hidden', width: '100%' }}
                >
                  <div style={{
                    borderTop: '1px solid rgba(217, 119, 6, 0.2)',
                    marginTop: 'var(--space-3)',
                    paddingTop: 'var(--space-3)',
                  }}>
                    <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-sm)', color: '#92400e', fontWeight: 600 }}>
                      Clinical Protocol: What to do if you missed an AED dose:
                    </h4>
                    <ul style={{ margin: 0, paddingLeft: 'var(--space-4)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                      <li><strong>If remembered within 4–6 hours:</strong> Take the missed dose immediately, then resume your normal schedule.</li>
                      <li><strong>If near your next scheduled dose:</strong> Skip the missed dose and take your next regular dose. <em>Never double up doses.</em></li>
                      <li><strong>If you vomited within 30 minutes of intake:</strong> Consult your neurologist or emergency care if seizure clusters occur.</li>
                    </ul>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {slotsLoading ? (
            <div className="dosing-timeline">
              {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: '200px', borderRadius: 'var(--radius-xl)' }} />)}
            </div>
          ) : dailySlots.length === 0 ? (
            <div className="glass-card" style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
              <Pill size={48} style={{ color: 'var(--color-text-placeholder)', margin: '0 auto var(--space-4)', opacity: 0.4 }} />
              <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 'var(--space-2)' }}>No Prescriptions in Your Schedule</h3>
              <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-6)' }}>
                Your neurologist will assign your medications, or you can record your current prescription to start daily tracking.
              </p>
              <button className="btn btn-primary btn-md" onClick={openAddModal}>
                Record Your Prescription
              </button>
            </div>
          ) : (
            <div className="dosing-timeline">
              {/* ── Morning Window ── */}
              {(() => {
                const isMissed = morningSlots.length > 0 && morningSlots.every(s => getSlotEffectiveStatus(s) === 'MISSED');
                const isCompleted = morningSlots.length > 0 && morningSlots.every(s => getSlotEffectiveStatus(s) === 'TAKEN');
                const isActive = isMorningWindowActive;

                return (
                  <div className={`glass-card dosing-slot-card ${isActive ? 'is-active-window' : ''} ${isMissed ? 'is-missed-window' : ''} ${isCompleted ? 'is-completed-window' : ''}`}>
                    <div className="dosing-slot-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Sunrise size={18} style={{ color: '#d97706' }} />
                        <span className="slot-title">Morning Window</span>
                      </div>
                      {isActive ? (
                        <div className="active-window-indicator">
                          <span className="pulsing-radar-dot"></span>
                          <span>DUE NOW</span>
                        </div>
                      ) : isCompleted ? (
                        <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                          <CheckCircle2 size={11} /> Completed
                        </span>
                      ) : isMissed ? (
                        <span className="glass-badge" style={{ color: '#dc2626', fontSize: '11px' }}>
                          <AlertCircle size={11} /> Missed Window
                        </span>
                      ) : (
                        <span className="slot-time-badge">08:00 AM</span>
                      )}
                    </div>

                    {isActive && (
                      <div className="active-window-banner">
                        <Bell size={13} />
                        <span>Current Intake Window — Scheduled for 08:00 AM</span>
                      </div>
                    )}

                    {isMissed && !isCompleted && (
                      <div className="missed-window-banner">
                        <AlertCircle size={13} />
                        <span>Dosing Cutoff Passed (12:00 PM) — Check Missed Protocol</span>
                      </div>
                    )}

                    {morningSlots.length === 0 ? (
                      <div className="slot-empty">No morning medications scheduled.</div>
                    ) : (
                      <div className="slot-meds-list">
                        {morningSlots.map((slot: TodayScheduleSlot) => {
                          const status = getSlotEffectiveStatus(slot);
                          return (
                            <div key={slot.slot_id} className={`slot-med-item ${status === 'TAKEN' ? 'is-taken' : status === 'MISSED' ? 'is-missed' : ''}`}>
                              <div className="slot-med-info">
                                <div className="slot-med-name">{slot.medication_name}</div>
                                <div className="slot-med-meta">
                                  {slot.dosage} · {slot.intake_timing}
                                </div>
                                {slot.prescribed_by_name && (
                                  <div
                                    style={{
                                      fontSize: '10px',
                                      color: isSelfReported(slot.prescribed_by_name)
                                        ? 'var(--color-text-muted)'
                                        : 'var(--color-primary)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      marginTop: '2px',
                                    }}
                                  >
                                    {isSelfReported(slot.prescribed_by_name) ? (
                                      <>
                                        <User size={10} />
                                        <span>Self-Reported</span>
                                      </>
                                    ) : (
                                      <>
                                        <Stethoscope size={10} />
                                        <span>{formatDoctorName(slot.prescribed_by_name)}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {status === 'TAKEN' ? (
                                <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                                  <CheckCircle2 size={12} /> Taken
                                </span>
                              ) : status === 'MISSED' ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                  <span className="glass-badge" style={{ color: '#dc2626', background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.2)', fontSize: '11px' }}>
                                    <AlertCircle size={12} /> Missed
                                  </span>
                                  <button
                                    className="btn btn-outline btn-sm take-dose-btn late-intake-btn"
                                    onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                    disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                    title="Record late medication intake"
                                  >
                                    <Check size={12} />
                                    <span>Log Late</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  className="btn btn-primary btn-sm take-dose-btn"
                                  onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                  disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                >
                                  <Check size={14} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ── Afternoon Window ── */}
              {(() => {
                const isMissed = afternoonSlots.length > 0 && afternoonSlots.every(s => getSlotEffectiveStatus(s) === 'MISSED');
                const isCompleted = afternoonSlots.length > 0 && afternoonSlots.every(s => getSlotEffectiveStatus(s) === 'TAKEN');
                const isActive = isAfternoonWindowActive || (currentHour >= 12 && currentHour < 18 && afternoonSlots.length > 0 && !isCompleted);

                return (
                  <div className={`glass-card dosing-slot-card ${isActive ? 'is-active-window' : ''} ${isMissed ? 'is-missed-window' : ''} ${isCompleted ? 'is-completed-window' : ''}`}>
                    <div className="dosing-slot-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Sun size={18} style={{ color: '#ea580c' }} />
                        <span className="slot-title">Afternoon Window</span>
                      </div>
                      {isActive ? (
                        <div className="active-window-indicator">
                          <span className="pulsing-radar-dot"></span>
                          <span>DUE NOW</span>
                        </div>
                      ) : isCompleted ? (
                        <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                          <CheckCircle2 size={11} /> Completed
                        </span>
                      ) : isMissed ? (
                        <span className="glass-badge" style={{ color: '#dc2626', fontSize: '11px' }}>
                          <AlertCircle size={11} /> Missed Window
                        </span>
                      ) : (
                        <span className="slot-time-badge">02:00 PM</span>
                      )}
                    </div>

                    {isActive && (
                      <div className="active-window-banner">
                        <Bell size={13} />
                        <span>Current Intake Window — Scheduled for 02:00 PM</span>
                      </div>
                    )}

                    {isMissed && !isCompleted && (
                      <div className="missed-window-banner">
                        <AlertCircle size={13} />
                        <span>Dosing Cutoff Passed (06:00 PM) — Check Missed Protocol</span>
                      </div>
                    )}

                    {afternoonSlots.length === 0 ? (
                      <div className="slot-empty">No mid-day medications scheduled.</div>
                    ) : (
                      <div className="slot-meds-list">
                        {afternoonSlots.map((slot: TodayScheduleSlot) => {
                          const status = getSlotEffectiveStatus(slot);
                          return (
                            <div key={slot.slot_id} className={`slot-med-item ${status === 'TAKEN' ? 'is-taken' : status === 'MISSED' ? 'is-missed' : ''}`}>
                              <div className="slot-med-info">
                                <div className="slot-med-name">{slot.medication_name}</div>
                                <div className="slot-med-meta">
                                  {slot.dosage} · {slot.intake_timing}
                                </div>
                                {slot.prescribed_by_name && (
                                  <div
                                    style={{
                                      fontSize: '10px',
                                      color: isSelfReported(slot.prescribed_by_name)
                                        ? 'var(--color-text-muted)'
                                        : 'var(--color-primary)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      marginTop: '2px',
                                    }}
                                  >
                                    {isSelfReported(slot.prescribed_by_name) ? (
                                      <>
                                        <User size={10} />
                                        <span>Self-Reported</span>
                                      </>
                                    ) : (
                                      <>
                                        <Stethoscope size={10} />
                                        <span>{formatDoctorName(slot.prescribed_by_name)}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {status === 'TAKEN' ? (
                                <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                                  <CheckCircle2 size={12} /> Taken
                                </span>
                              ) : status === 'MISSED' ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                  <span className="glass-badge" style={{ color: '#dc2626', background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.2)', fontSize: '11px' }}>
                                    <AlertCircle size={12} /> Missed
                                  </span>
                                  <button
                                    className="btn btn-outline btn-sm take-dose-btn late-intake-btn"
                                    onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                    disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                    title="Record late medication intake"
                                  >
                                    <Check size={12} />
                                    <span>Log Late</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  className="btn btn-primary btn-sm take-dose-btn"
                                  onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                  disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                >
                                  <Check size={14} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ── Night Window ── */}
              {(() => {
                const isCompleted = nightSlots.length > 0 && nightSlots.every(s => getSlotEffectiveStatus(s) === 'TAKEN');
                const isActive = isNightWindowActive || ((currentHour >= 18 || currentHour < 5) && nightSlots.length > 0 && !isCompleted);

                return (
                  <div className={`glass-card dosing-slot-card ${isActive ? 'is-active-window' : ''} ${isCompleted ? 'is-completed-window' : ''}`}>
                    <div className="dosing-slot-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Moon size={18} style={{ color: '#4f46e5' }} />
                        <span className="slot-title">Night Window</span>
                      </div>
                      {isActive ? (
                        <div className="active-window-indicator">
                          <span className="pulsing-radar-dot"></span>
                          <span>DUE NOW</span>
                        </div>
                      ) : isCompleted ? (
                        <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                          <CheckCircle2 size={11} /> Completed
                        </span>
                      ) : (
                        <span className="slot-time-badge">08:00 PM</span>
                      )}
                    </div>

                    {isActive && (
                      <div className="active-window-banner">
                        <Bell size={13} />
                        <span>Current Intake Window — Scheduled for 08:00 PM</span>
                      </div>
                    )}

                    {nightSlots.length === 0 ? (
                      <div className="slot-empty">No nocturnal medications scheduled.</div>
                    ) : (
                      <div className="slot-meds-list">
                        {nightSlots.map((slot: TodayScheduleSlot) => {
                          const status = getSlotEffectiveStatus(slot);
                          return (
                            <div key={slot.slot_id} className={`slot-med-item ${status === 'TAKEN' ? 'is-taken' : status === 'MISSED' ? 'is-missed' : ''}`}>
                              <div className="slot-med-info">
                                <div className="slot-med-name">{slot.medication_name}</div>
                                <div className="slot-med-meta">
                                  {slot.dosage} · {slot.intake_timing}
                                </div>
                                {slot.prescribed_by_name && (
                                  <div
                                    style={{
                                      fontSize: '10px',
                                      color: isSelfReported(slot.prescribed_by_name)
                                        ? 'var(--color-text-muted)'
                                        : 'var(--color-primary)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      marginTop: '2px',
                                    }}
                                  >
                                    {isSelfReported(slot.prescribed_by_name) ? (
                                      <>
                                        <User size={10} />
                                        <span>Self-Reported</span>
                                      </>
                                    ) : (
                                      <>
                                        <Stethoscope size={10} />
                                        <span>{formatDoctorName(slot.prescribed_by_name)}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {status === 'TAKEN' ? (
                                <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                                  <CheckCircle2 size={12} /> Taken
                                </span>
                              ) : status === 'MISSED' ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                  <span className="glass-badge" style={{ color: '#dc2626', background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.2)', fontSize: '11px' }}>
                                    <AlertCircle size={12} /> Missed
                                  </span>
                                  <button
                                    className="btn btn-outline btn-sm take-dose-btn late-intake-btn"
                                    onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                    disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                    title="Record late medication intake"
                                  >
                                    <Check size={12} />
                                    <span>Log Late</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  className="btn btn-primary btn-sm take-dose-btn"
                                  onClick={() => logDoseMutation.mutate({ medId: slot.medication_id, slotId: slot.slot_id, timeWindow: slot.time_window })}
                                  disabled={logDoseMutation.isPending && logDoseMutation.variables?.slotId === slot.slot_id}
                                >
                                  <Check size={14} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════
          TAB 2: ALL PRESCRIPTIONS & REAL-TIME SEARCH FILTER
          ══════════════════════════════════════════════════ */}
      {activeTab === 'prescriptions' && (
        <motion.div
          key="prescriptions"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}
        >
          {/* Search & Action Bar */}
          <div className="meds-search-bar-wrap">
            <div className="meds-search-input-box">
              <Search size={16} style={{ color: 'var(--color-text-placeholder)' }} />
              <input
                type="text"
                placeholder="Search prescription by drug name or clinical note..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setMedsPage(1);
                }}
                className="meds-search-input"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <div className="time-filter-chips">
                <button
                  className={`filter-chip-btn ${timeFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setTimeFilter('all')}
                >
                  All
                </button>
                <button
                  className={`filter-chip-btn ${timeFilter === 'morning' ? 'active' : ''}`}
                  onClick={() => setTimeFilter('morning')}
                >
                  <Sunrise size={12} /> Morning
                </button>
                <button
                  className={`filter-chip-btn ${timeFilter === 'afternoon' ? 'active' : ''}`}
                  onClick={() => setTimeFilter('afternoon')}
                >
                  <Sun size={12} /> Noon
                </button>
                <button
                  className={`filter-chip-btn ${timeFilter === 'night' ? 'active' : ''}`}
                  onClick={() => setTimeFilter('night')}
                >
                  <Moon size={12} /> Night
                </button>
              </div>

              <button className="btn btn-primary btn-sm" onClick={openAddModal} style={{ whiteSpace: 'nowrap' }}>
                <Pill size={14} />
                <span>+ Add Prescription</span>
              </button>
            </div>
          </div>

          {/* Prescriptions Grid */}
          {medsLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 'var(--space-4)' }}>
              {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: '180px', borderRadius: 'var(--radius-xl)' }} />)}
            </div>
          ) : filteredMeds.length === 0 ? (
            <div className="glass-card" style={{ padding: 'var(--space-10)', textAlign: 'center' }}>
              <ListFilter size={40} style={{ color: 'var(--color-text-placeholder)', margin: '0 auto var(--space-3)', opacity: 0.4 }} />
              <h4 style={{ margin: '0 0 var(--space-1)' }}>No matching prescriptions found</h4>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', margin: 0 }}>
                Try adjusting your search query or time filter.
              </p>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 'var(--space-4)' }}>
                {filteredMeds
                  .slice((medsPage - 1) * MEDS_PER_PAGE, medsPage * MEDS_PER_PAGE)
                  .map((med: Medication) => (
                    <motion.div
                      key={med.id}
                      className="glass-card prescription-card"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <div className="rx-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                          <div className="rx-icon-aura">
                            <Pill size={20} />
                          </div>
                          <div>
                            <h3 className="rx-name">{med.name}</h3>
                            <span className="rx-dosage">{med.dosage} · {med.frequency}</span>
                          </div>
                        </div>

                        <button
                          onClick={() => setMedToDelete({ id: med.id, name: med.name })}
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--color-error)', padding: '6px' }}
                          title="Remove prescription"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className="rx-details-list">
                        {med.prescribed_by_name ? (
                          <div className="rx-detail-row" style={{ color: 'var(--color-primary-dark)', fontWeight: 600 }}>
                            <Stethoscope size={13} style={{ color: 'var(--color-primary)' }} />
                            <span>
                              {formatDoctorName(med.prescribed_by_name)} {med.prescribed_by_pmdc && `(PMDC: ${med.prescribed_by_pmdc})`}
                            </span>
                          </div>
                        ) : (
                          <div className="rx-detail-row">
                            <Activity size={13} style={{ color: 'var(--color-text-placeholder)' }} />
                            <span>Prescriber: <strong>Self-Reported / Patient Logged</strong></span>
                          </div>
                        )}

                        <div className="rx-detail-row">
                          <Clock size={13} style={{ color: 'var(--color-secondary)' }} />
                          <span>Timing: <strong>{med.intake_timing || 'With water after food'}</strong></span>
                        </div>
                        <div className="rx-detail-row">
                          <Calendar size={13} style={{ color: 'var(--color-primary)' }} />
                          <span>Started: <strong>{new Date(med.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</strong></span>
                        </div>
                        {med.notes && (
                          <div className="rx-notes-box">
                            <Info size={12} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                            <span>"{med.notes}"</span>
                          </div>
                        )}
                      </div>

                      <div className="rx-card-footer">
                        <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px' }}>
                          <CheckCircle2 size={12} /> Active Therapy
                        </span>

                        {(() => {
                          const medSlots = dailySlots.filter(s => s.medication_id === med.id);
                          const isAllTaken = medSlots.length > 0
                            ? medSlots.every(s => s.status === 'TAKEN' || loggedSlotIds.has(s.slot_id))
                            : logs.some(l => l.medication_id === med.id && new Date(l.taken_at).toDateString() === new Date().toDateString());

                          if (isAllTaken) {
                            return (
                              <span className="glass-badge" style={{ color: 'var(--color-success)', fontSize: '11px', background: 'rgba(56, 161, 105, 0.1)', border: '1px solid rgba(56, 161, 105, 0.2)' }}>
                                <CheckCircle2 size={12} /> Logged Today
                              </span>
                            );
                          }

                          const pendingSlot = medSlots.find(s => s.status !== 'TAKEN' && !loggedSlotIds.has(s.slot_id));
                          const targetSlotId = pendingSlot ? pendingSlot.slot_id : `slot-${med.id}-morning`;
                          const targetTimeWindow = pendingSlot ? pendingSlot.time_window : 'Morning';

                          return (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => logDoseMutation.mutate({ medId: med.id, slotId: targetSlotId, timeWindow: targetTimeWindow })}
                              disabled={logDoseMutation.isPending && logDoseMutation.variables?.medId === med.id}
                              style={{ fontSize: '11px', padding: '4px 10px' }}
                            >
                              <Check size={13} />
                              <span>Log Dose</span>
                            </button>
                          );
                        })()}
                      </div>
                    </motion.div>
                  ))}
              </div>

              <Pagination
                currentPage={medsPage}
                totalPages={Math.ceil(filteredMeds.length / MEDS_PER_PAGE)}
                totalItems={filteredMeds.length}
                pageSize={MEDS_PER_PAGE}
                itemName="prescriptions"
                onPageChange={setMedsPage}
              />
            </>
          )}
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════
          TAB 3: ADHERENCE LOGS & HISTORICAL AUDIT (POSTGRESQL)
          ══════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <motion.div
          key="history"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="glass-card" style={{ padding: 'var(--space-6)' }}>
            <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Calendar size={18} style={{ color: 'var(--color-primary)' }} />
                <h3>Medication Adherence History & Clinical Audit</h3>
              </div>
              <span className="glass-badge">{filteredLogs.length} Filtered / {logs.length} Total Doses</span>
            </div>

            {/* History Filter Toolbar */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-3)',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 'var(--space-3) var(--space-4)',
                background: 'rgba(255, 255, 255, 0.4)',
                backdropFilter: 'blur(10px)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border-subtle)',
                marginBottom: 'var(--space-4)',
              }}
            >
              {/* Search */}
              <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input
                  type="text"
                  placeholder="Filter by drug name or remarks..."
                  value={historySearch}
                  onChange={(e) => { setHistorySearch(e.target.value); setLogsPage(1); }}
                  style={{
                    width: '100%',
                    padding: '6px 10px 6px 30px',
                    fontSize: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    background: 'rgba(255, 255, 255, 0.8)',
                    color: 'var(--color-text)',
                  }}
                />
              </div>

              {/* Date Presets */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Filter size={11} /> Date:
                </span>
                {(['ALL', 'TODAY', '7D', '30D'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => { setHistoryDatePreset(preset); setHistoryCustomDate(''); setLogsPage(1); }}
                    style={{
                      padding: '4px 10px',
                      fontSize: '11px',
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: historyDatePreset === preset ? 'var(--color-primary)' : 'var(--color-border)',
                      background: historyDatePreset === preset ? 'var(--color-primary)' : 'rgba(255,255,255,0.7)',
                      color: historyDatePreset === preset ? '#fff' : 'var(--color-text-muted)',
                      fontWeight: historyDatePreset === preset ? 600 : 500,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {preset === 'ALL' ? 'All Time' : preset === 'TODAY' ? 'Today' : preset === '7D' ? 'Past 7 Days' : 'Past 30 Days'}
                  </button>
                ))}

                {/* Custom Date Input */}
                <input
                  type="date"
                  value={historyCustomDate}
                  onChange={(e) => {
                    setHistoryCustomDate(e.target.value);
                    setHistoryDatePreset('CUSTOM');
                    setLogsPage(1);
                  }}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: historyDatePreset === 'CUSTOM' ? 'var(--color-primary)' : 'var(--color-border)',
                    background: historyDatePreset === 'CUSTOM' ? 'rgba(56, 161, 105, 0.08)' : 'rgba(255,255,255,0.7)',
                    color: 'var(--color-text)',
                    cursor: 'pointer',
                  }}
                  title="Pick specific date to filter"
                />
              </div>

              {/* Status Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <select
                  value={historyStatusFilter}
                  onChange={(e) => { setHistoryStatusFilter(e.target.value as any); setLogsPage(1); }}
                  style={{
                    padding: '4px 10px',
                    fontSize: '11px',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                    background: 'rgba(255,255,255,0.8)',
                    color: 'var(--color-text)',
                    cursor: 'pointer',
                  }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="TAKEN">Taken Only</option>
                  <option value="MISSED">Missed Only</option>
                  <option value="SKIPPED">Skipped Only</option>
                </select>
              </div>
            </div>

            {logsLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: '44px', borderRadius: 'var(--radius-md)' }} />)}
              </div>
            ) : filteredLogs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 'var(--space-8)', color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
                {logs.length === 0
                  ? 'No dose logs recorded yet. Use the "Mark Taken" buttons in Today\'s Schedule to log intake.'
                  : 'No dose logs match your search and date filters.'}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                      <th style={{ padding: 'var(--space-2)' }}>Log ID</th>
                      <th style={{ padding: 'var(--space-2)' }}>Medication / Schedule</th>
                      <th style={{ padding: 'var(--space-2)' }}>Timestamp Taken</th>
                      <th style={{ padding: 'var(--space-2)' }}>Status</th>
                      <th style={{ padding: 'var(--space-2)', textAlign: 'right' }}>Clinical Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs
                      .slice((logsPage - 1) * LOGS_PER_PAGE, logsPage * LOGS_PER_PAGE)
                      .map((l) => (
                        <tr key={l.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: 'var(--space-3) var(--space-2)', fontWeight: 600 }}>#{l.id}</td>
                          <td style={{ padding: 'var(--space-3) var(--space-2)' }}>
                            <div style={{ fontWeight: 600, color: 'var(--color-text-main)' }}>
                              {l.medication_name || 'Prescription Dose'}
                            </div>
                            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                              {l.notes || (l.dose_taken ? `Dose: ${l.dose_taken}` : 'Routine dose taken on time')}
                            </div>
                          </td>
                          <td style={{ padding: 'var(--space-3) var(--space-2)', fontSize: 'var(--text-xs)' }}>
                            {new Date(l.taken_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ padding: 'var(--space-3) var(--space-2)' }}>
                            <span
                              className="glass-badge"
                              style={{
                                color: l.status === 'TAKEN' ? 'var(--color-success)' : 'var(--color-warning)',
                                fontSize: '11px',
                              }}
                            >
                              <CheckCircle2 size={11} /> {l.status}
                            </span>
                          </td>
                          <td style={{ padding: 'var(--space-3) var(--space-2)', textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setSelectedLog(l)}
                              style={{
                                fontSize: '11px',
                                padding: '4px 10px',
                                borderRadius: '8px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                background: 'rgba(255, 255, 255, 0.7)',
                                backdropFilter: 'blur(8px)',
                                border: '1px solid rgba(0, 0, 0, 0.08)',
                                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.03)',
                                cursor: 'pointer',
                              }}
                              title="Inspect full clinical dose record"
                            >
                              <Eye size={12} style={{ color: 'var(--color-primary)' }} />
                              <span>Inspect</span>
                              <ChevronRight size={11} style={{ opacity: 0.6 }} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>

                <Pagination
                  currentPage={logsPage}
                  totalPages={Math.ceil(filteredLogs.length / LOGS_PER_PAGE)}
                  totalItems={filteredLogs.length}
                  pageSize={LOGS_PER_PAGE}
                  itemName="dose logs"
                  onPageChange={setLogsPage}
                />
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ── Dose Inspection & Details Modal (Neomorphic / Glass Dossier) ── */}
      <AnimatePresence>
        {selectedLog && (() => {
          const matchedMed = medications.find(m => m.id === selectedLog.medication_id);
          const formattedDoc = matchedMed?.prescribed_by_name ? formatDoctorName(matchedMed.prescribed_by_name) : 'Self-Reported / Patient Logged';

          return (
            <div
              className="glass-backdrop"
              onClick={() => setSelectedLog(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 'var(--space-6)',
                zIndex: 1000,
              }}
            >
              <motion.div
                className="glass-modal"
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  maxWidth: '560px',
                  width: '100%',
                  padding: 'var(--space-8)',
                  borderRadius: 'var(--radius-2xl)',
                }}
              >
                {/* Header */}
                <div className="bento-header" style={{ marginBottom: 'var(--space-5)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: 'var(--radius-xl)',
                        background: 'rgba(56, 161, 105, 0.12)',
                        color: 'var(--color-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid rgba(56, 161, 105, 0.2)',
                      }}
                    >
                      <FileText size={22} />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                        Adherence Log #{selectedLog.id}
                      </div>
                      <h3 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
                        {selectedLog.medication_name || matchedMed?.name || 'Medication Dose'}
                      </h3>
                    </div>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedLog(null)}
                    style={{ padding: '6px', borderRadius: 'var(--radius-full)' }}
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Hero Summary Badge */}
                <div
                  style={{
                    padding: '14px 18px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'rgba(56, 161, 105, 0.06)',
                    border: '1px solid rgba(56, 161, 105, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 'var(--space-5)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <CheckCircle2 size={20} style={{ color: 'var(--color-success)' }} />
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-text)' }}>
                        {selectedLog.dose_taken || matchedMed?.dosage || 'Scheduled Dose'} Recorded
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                        Intake status: <strong>{selectedLog.status}</strong>
                      </div>
                    </div>
                  </div>
                  <span
                    className="glass-badge"
                    style={{
                      color: selectedLog.status === 'TAKEN' ? 'var(--color-success)' : 'var(--color-warning)',
                      fontSize: '11px',
                    }}
                  >
                    {selectedLog.status}
                  </span>
                </div>

                {/* Clinical Attributes Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: 'var(--space-5)' }}>
                  <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.02)', border: '1px solid var(--color-border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                      <Calendar size={12} style={{ color: 'var(--color-primary)' }} />
                      <span>Date & Timestamp</span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                      {new Date(selectedLog.taken_at).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.02)', border: '1px solid var(--color-border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                      <Stethoscope size={12} style={{ color: 'var(--color-primary)' }} />
                      <span>Prescribing Source</span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                      {formattedDoc}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.02)', border: '1px solid var(--color-border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                      <Clock size={12} style={{ color: 'var(--color-secondary)' }} />
                      <span>Timing Protocol</span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                      {matchedMed?.intake_timing || 'With water after food'}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.02)', border: '1px solid var(--color-border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                      <Pill size={12} style={{ color: 'var(--color-primary)' }} />
                      <span>Frequency Regimen</span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                      {matchedMed?.frequency || 'Standard Scheduled Dosing'}
                    </div>
                  </div>
                </div>

                {/* Notes & Remarks */}
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.02)', border: '1px solid var(--color-border-subtle)', marginBottom: 'var(--space-6)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                    <Info size={12} style={{ color: 'var(--color-primary)' }} />
                    <span>Clinical Intake Notes & Instructions</span>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--color-text)', lineHeight: 1.5 }}>
                    {selectedLog.notes || matchedMed?.notes || 'Dose taken on schedule as prescribed.'}
                  </div>
                </div>

                {/* Footer Action */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-md"
                    onClick={() => setSelectedLog(null)}
                    style={{ minWidth: '130px' }}
                  >
                    Done
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ── Add Medication Modal (Spacious & Clean) ── */}
      <AnimatePresence>
        {modalOpen && (
          <div className="glass-backdrop" onClick={closeModal} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-6)', zIndex: 1000 }}>
            <motion.div
              className="glass-modal"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              style={{ maxWidth: '720px', width: '100%', padding: 'var(--space-8)', borderRadius: 'var(--radius-2xl)' }}
            >
              {/* Header */}
              <div className="bento-header" style={{ marginBottom: 'var(--space-5)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: 'var(--radius-xl)',
                    background: 'var(--color-primary-50)',
                    color: 'var(--color-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Pill size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Record Prescription Regimen</h3>
                    <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      Enter doctor-prescribed medication, daily dosage timings, and clinical notes.
                    </p>
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={closeModal} style={{ padding: '6px', borderRadius: 'var(--radius-full)' }}>
                  <X size={18} />
                </button>
              </div>

              {/* Clean Quick Preset Panel */}
              <div className="rx-presets-panel">
                <div className="rx-presets-header">
                  <Sparkles size={14} style={{ color: 'var(--color-primary)' }} />
                  <span>Quick Presets — Standard Antiepileptic Drugs (AEDs):</span>
                </div>
                <div className="rx-presets-grid">
                  {PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className={`preset-chip-btn ${selectedPreset === p.name ? 'active' : ''}`}
                      onClick={() => applyPreset(p)}
                    >
                      <span style={{ fontWeight: 600 }}>{p.name}</span>
                      <span className="preset-brand-tag">{p.brand_name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <Input
                  id="med_name"
                  label="Medication Name & Formulation"
                  placeholder="e.g. Levetiracetam (Keppra)"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData(p => ({ ...p, name: e.target.value }))}
                />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
                  <Input
                    id="med_dosage"
                    label="Dosage per Intake"
                    placeholder="e.g. 500mg, 10ml"
                    required
                    value={formData.dosage}
                    onChange={(e) => setFormData(p => ({ ...p, dosage: e.target.value }))}
                  />

                  <Select
                    id="med_freq"
                    label="Dosing Frequency"
                    value={formData.frequency}
                    onChange={(val) => setFormData(p => ({ ...p, frequency: val }))}
                    options={[
                      { value: 'Twice daily (BID)', label: 'Twice daily (Morning & Night)' },
                      { value: 'Once daily (Morning)', label: 'Once daily (Morning)' },
                      { value: 'Once daily (Night)', label: 'Once daily (Bedtime)' },
                      { value: 'Three times daily (TID)', label: 'Three times daily (TID)' },
                      { value: 'As needed (PRN Rescue)', label: 'Emergency Rescue (PRN)' },
                    ]}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
                  <Input
                    id="med_start"
                    type="date"
                    label="Prescription Start Date"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={formData.start_date}
                    onChange={(e) => setFormData(p => ({ ...p, start_date: e.target.value }))}
                  />

                  <Input
                    id="med_timing"
                    label="Intake Timing Instructions"
                    placeholder="e.g. With water after food"
                    value={formData.intake_timing || ''}
                    onChange={(e) => setFormData(p => ({ ...p, intake_timing: e.target.value }))}
                  />
                </div>

                <Input
                  id="med_notes"
                  label="Doctor Instructions / Notes"
                  placeholder="e.g. Prescribed by Dr. Faisal. Titrate up every 2 weeks."
                  value={formData.notes || ''}
                  onChange={(e) => setFormData(p => ({ ...p, notes: e.target.value }))}
                />

                {formError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--color-error)', fontSize: 'var(--text-xs)' }}>
                    <AlertCircle size={14} />
                    <span>{formError}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', marginTop: 'var(--space-3)' }}>
                  <button type="button" className="btn btn-outline btn-md" onClick={closeModal}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-md" disabled={createMutation.isPending} style={{ minWidth: '160px' }}>
                    {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Pill size={16} />}
                    <span>Save Prescription</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Confirm Delete Prescription Dialog ── */}
      <ConfirmDialog
        isOpen={medToDelete !== null}
        title="Discontinue Medication Prescription?"
        description={`Are you sure you want to remove ${medToDelete?.name} from your active medication regimen? This will cease daily dosage reminders.`}
        confirmText="Yes, Discontinue"
        cancelText="Keep Prescription"
        variant="danger"
        onConfirm={() => {
          if (medToDelete) deleteMutation.mutate(medToDelete.id);
        }}
        onClose={() => setMedToDelete(null)}
      />
    </div>
  );
}
