import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Pill,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sunrise,
  Sun,
  Moon,
  Stethoscope,
  Check,
  Award,
  History,
} from 'lucide-react';
import {
  medicationsApi,
  type Medication,
  type TodayScheduleSlot,
  type MedicationLog,
} from '../../../api/medications';
import type { ConnectedPatient } from '../../../api/connections';
import { useToast } from '../../../providers/ToastProvider';
import { Pagination } from '../../../components/ui/Pagination';

interface CaretakerMedicationsViewProps {
  patient: ConnectedPatient;
}

type MedViewSubTab = 'today-schedule' | 'prescriptions' | 'history';

export const CaretakerMedicationsView: React.FC<CaretakerMedicationsViewProps> = ({
  patient,
}) => {
  const patientUserId = patient.patient?.id;
  const canProxy = patient.can_proxy ?? false;
  const queryClient = useQueryClient();
  const toast = useToast();

  const [subTab, setSubTab] = useState<MedViewSubTab>('today-schedule');
  const [historyPage, setHistoryPage] = useState(1);

  // ── Queries ──
  // 1. Prescriptions List
  const { data: medsData, isLoading: medsLoading } = useQuery({
    queryKey: ['medications', 'caretaker-list', patientUserId],
    queryFn: () => medicationsApi.getMedications({ patient_user_id: patientUserId, is_active: true }),
    enabled: !!patientUserId,
  });
  const medications: Medication[] = medsData?.items || (Array.isArray(medsData) ? medsData : []);

  // 2. Today's Daily Schedule & Live Dosing Slots
  const { data: dailySlots = [], isLoading: slotsLoading } = useQuery({
    queryKey: ['medications', 'caretaker-daily-schedule', patientUserId],
    queryFn: () => medicationsApi.getDailySchedule({ patient_user_id: patientUserId }),
    enabled: !!patientUserId,
    refetchInterval: 10000,
  });

  // 3. Adherence Stats
  const { data: adherenceStats } = useQuery({
    queryKey: ['medications', 'caretaker-adherence-stats', patientUserId],
    queryFn: () => medicationsApi.getAdherenceStats({ patient_user_id: patientUserId }),
    enabled: !!patientUserId,
  });

  // 4. Dose History Logs
  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['medications', 'caretaker-logs', patientUserId, historyPage],
    queryFn: () => medicationsApi.getLogs({ patient_user_id: patientUserId, skip: (historyPage - 1) * 8, limit: 8 }),
    enabled: !!patientUserId,
  });
  const logs: MedicationLog[] = historyData?.items || [];
  const totalLogs = historyData?.total || 0;

  // ── Dosing Windows Categorization ──
  const morningSlots = dailySlots.filter((s: TodayScheduleSlot) => s.time_window === 'Morning');
  const afternoonSlots = dailySlots.filter((s: TodayScheduleSlot) => s.time_window === 'Afternoon');
  const nightSlots = dailySlots.filter((s: TodayScheduleSlot) => s.time_window === 'Night');

  const takenSlotsCount = dailySlots.filter((s: TodayScheduleSlot) => s.status === 'TAKEN').length;

  // ── Mutation: Caregiver Mark Taken on Behalf of Patient ──
  const logDoseMutation = useMutation({
    mutationFn: async (payload: { medId: number; status: 'TAKEN' | 'MISSED' | 'SKIPPED'; time_window?: string; dose_taken?: string; notes?: string }) => {
      return medicationsApi.logMedicationDose(
        payload.medId,
        {
          status: payload.status,
          dose_taken: payload.dose_taken,
          time_window: payload.time_window,
          notes: payload.notes || `Caregiver verified intake for ${patient.patient?.full_name}`,
        },
        { patient_user_id: patientUserId }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medications'] });
      queryClient.invalidateQueries({ queryKey: ['caretaker', 'patient-stats'] });
      toast.success('Dose record successfully marked as taken.');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to record dose log.');
    },
  });

  const handleQuickLogDose = (medId: number, status: 'TAKEN' | 'MISSED' = 'TAKEN', timeWindow?: string) => {
    if (!canProxy) {
      toast.error('Proxy logging is disabled for this patient relationship.');
      return;
    }
    const targetMed = medications.find((m) => m.id === medId);
    logDoseMutation.mutate({
      medId,
      status,
      time_window: timeWindow,
      dose_taken: targetMed?.dosage,
      notes: `Caregiver logged ${status.toLowerCase()} dose on behalf of ${patient.patient?.full_name}`,
    });
  };

  return (
    <section className="glass-card caretaker-tab-content-card" aria-label="Medication Monitoring Console">
      {/* ── Main Tab Header ── */}
      <div className="tab-card-header">
        <div>
          <h3 className="tab-card-title">Medication Regimen &amp; Adherence Tracking</h3>
          <p className="tab-card-subtitle">
            Clinical monitoring of scheduled timing windows, adherence compliance, and caregiver intake verification for <strong>{patient.patient?.full_name}</strong>.
          </p>
        </div>
      </div>

      {/* ── Clinical Adherence KPI Ribbon ── */}
      <div className="caretaker-med-metrics-ribbon">
        <div className="med-kpi-card">
          <div className="kpi-icon-aura green">
            <Award size={18} />
          </div>
          <div>
            <span className="kpi-label">7-Day Adherence</span>
            <div className="kpi-val green">
              {adherenceStats?.adherence_7d_percent ?? 100}%
            </div>
            <span className="kpi-sub">
              Status: <strong>{adherenceStats?.status_level ?? 'OPTIMAL'}</strong>
            </span>
          </div>
        </div>

        <div className="med-kpi-card">
          <div className="kpi-icon-aura blue">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <span className="kpi-label">Today's Progress</span>
            <div className="kpi-val blue">
              {takenSlotsCount} / {dailySlots.length || medications.length || 0}
            </div>
            <span className="kpi-sub">
              {dailySlots.length > 0 && takenSlotsCount === dailySlots.length
                ? 'All Scheduled Doses Completed'
                : 'Dosing In Progress'}
            </span>
          </div>
        </div>

        <div className="med-kpi-card">
          <div className="kpi-icon-aura amber">
            <Clock size={18} />
          </div>
          <div>
            <span className="kpi-label">Next Scheduled Dose</span>
            <div className="kpi-val amber">
              {adherenceStats?.next_reminder_time || (dailySlots.length > 0 ? 'Today 08:00 PM' : 'None Scheduled')}
            </div>
            <span className="kpi-sub">Automated Reminder Alert</span>
          </div>
        </div>

        <div className="med-kpi-card">
          <div className="kpi-icon-aura teal">
            <Pill size={18} />
          </div>
          <div>
            <span className="kpi-label">Active Prescriptions</span>
            <div className="kpi-val">
              {medications.length} AEDs
            </div>
            <span className="kpi-sub">Prescribed Therapy</span>
          </div>
        </div>
      </div>

      {/* ── Sub-Tab Switcher ── */}
      <div className="caretaker-med-subtabs-nav" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'today-schedule'}
          className={`med-subtab-btn ${subTab === 'today-schedule' ? 'active' : ''}`}
          onClick={() => setSubTab('today-schedule')}
        >
          <Sunrise size={15} />
          <span>Today's Daily Schedule</span>
          {dailySlots.length > 0 && (
            <span className="subtab-count-pill">{dailySlots.length}</span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'prescriptions'}
          className={`med-subtab-btn ${subTab === 'prescriptions' ? 'active' : ''}`}
          onClick={() => setSubTab('prescriptions')}
        >
          <Pill size={15} />
          <span>Active Prescriptions</span>
          <span className="subtab-count-pill">{medications.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          className={`med-subtab-btn ${subTab === 'history' ? 'active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          <History size={15} />
          <span>Dose History Log</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════
          SUBTAB 1: TODAY'S LIVE DOSING WINDOWS
          ══════════════════════════════════════════════════ */}
      {subTab === 'today-schedule' && (
        <div className="caretaker-dosing-schedule-view">
          {slotsLoading ? (
            <div className="skeleton-list">
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: '140px', borderRadius: '14px' }} />
              ))}
            </div>
          ) : dailySlots.length === 0 ? (
            <div className="empty-state-container">
              <Pill size={44} className="empty-state-icon" />
              <h4>No Prescriptions Scheduled for Today</h4>
              <p>
                When prescriptions are recorded or active, their morning, afternoon, and night timing slots will appear here for easy monitoring.
              </p>
            </div>
          ) : (
            <div className="dosing-windows-grid">
              {/* ── 1. MORNING WINDOW ── */}
              <div className={`dosing-window-card ${morningSlots.length > 0 && morningSlots.every((s) => s.status === 'TAKEN') ? 'completed' : ''}`}>
                <div className="window-card-header">
                  <div className="window-title-wrap">
                    <Sunrise size={18} className="window-icon morning" />
                    <div>
                      <h4 className="window-heading">Morning Window</h4>
                      <span className="window-time-label">Scheduled: 08:00 AM – 10:00 AM</span>
                    </div>
                  </div>
                  {morningSlots.length > 0 && (
                    <span className={`window-status-pill ${morningSlots.every((s) => s.status === 'TAKEN') ? 'taken' : morningSlots.some((s) => s.status === 'MISSED') ? 'missed' : 'pending'}`}>
                      {morningSlots.every((s) => s.status === 'TAKEN')
                        ? 'Completed'
                        : morningSlots.some((s) => s.status === 'MISSED')
                        ? 'Missed Window'
                        : 'Scheduled'}
                    </span>
                  )}
                </div>

                <div className="window-slots-body">
                  {morningSlots.length === 0 ? (
                    <p className="no-slot-text">No morning doses required.</p>
                  ) : (
                    morningSlots.map((slot) => (
                      <div key={slot.slot_id} className={`slot-item ${slot.status.toLowerCase()}`}>
                        <div className="slot-info">
                          <div className="slot-med-name">{slot.medication_name}</div>
                          <div className="slot-med-details">
                            {slot.dosage} · {slot.intake_timing}
                          </div>
                          {slot.prescribed_by_name && (
                            <div className="slot-prescriber">
                              <Stethoscope size={11} />
                              <span>{slot.prescribed_by_name}</span>
                            </div>
                          )}
                        </div>

                        <div className="slot-action-area">
                          {slot.status === 'TAKEN' ? (
                            <span className="slot-badge taken">
                              <CheckCircle2 size={13} />
                              <span>Taken {slot.logged_at ? `at ${new Date(slot.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Today'}</span>
                            </span>
                          ) : slot.status === 'MISSED' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge missed">
                                <AlertCircle size={13} />
                                <span>Missed</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge pending">
                                <Clock size={13} />
                                <span>Due Today</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* ── 2. AFTERNOON WINDOW ── */}
              <div className={`dosing-window-card ${afternoonSlots.length > 0 && afternoonSlots.every((s) => s.status === 'TAKEN') ? 'completed' : ''}`}>
                <div className="window-card-header">
                  <div className="window-title-wrap">
                    <Sun size={18} className="window-icon afternoon" />
                    <div>
                      <h4 className="window-heading">Afternoon Window</h4>
                      <span className="window-time-label">Scheduled: 01:00 PM – 03:00 PM</span>
                    </div>
                  </div>
                  {afternoonSlots.length > 0 && (
                    <span className={`window-status-pill ${afternoonSlots.every((s) => s.status === 'TAKEN') ? 'taken' : afternoonSlots.some((s) => s.status === 'MISSED') ? 'missed' : 'pending'}`}>
                      {afternoonSlots.every((s) => s.status === 'TAKEN')
                        ? 'Completed'
                        : afternoonSlots.some((s) => s.status === 'MISSED')
                        ? 'Missed Window'
                        : 'Scheduled'}
                    </span>
                  )}
                </div>

                <div className="window-slots-body">
                  {afternoonSlots.length === 0 ? (
                    <p className="no-slot-text">No afternoon doses required.</p>
                  ) : (
                    afternoonSlots.map((slot) => (
                      <div key={slot.slot_id} className={`slot-item ${slot.status.toLowerCase()}`}>
                        <div className="slot-info">
                          <div className="slot-med-name">{slot.medication_name}</div>
                          <div className="slot-med-details">
                            {slot.dosage} · {slot.intake_timing}
                          </div>
                          {slot.prescribed_by_name && (
                            <div className="slot-prescriber">
                              <Stethoscope size={11} />
                              <span>{slot.prescribed_by_name}</span>
                            </div>
                          )}
                        </div>

                        <div className="slot-action-area">
                          {slot.status === 'TAKEN' ? (
                            <span className="slot-badge taken">
                              <CheckCircle2 size={13} />
                              <span>Taken {slot.logged_at ? `at ${new Date(slot.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Today'}</span>
                            </span>
                          ) : slot.status === 'MISSED' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge missed">
                                <AlertCircle size={13} />
                                <span>Missed</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge pending">
                                <Clock size={13} />
                                <span>Due Today</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* ── 3. NIGHT WINDOW ── */}
              <div className={`dosing-window-card ${nightSlots.length > 0 && nightSlots.every((s) => s.status === 'TAKEN') ? 'completed' : ''}`}>
                <div className="window-card-header">
                  <div className="window-title-wrap">
                    <Moon size={18} className="window-icon night" />
                    <div>
                      <h4 className="window-heading">Night Window</h4>
                      <span className="window-time-label">Scheduled: 08:00 PM – 10:00 PM</span>
                    </div>
                  </div>
                  {nightSlots.length > 0 && (
                    <span className={`window-status-pill ${nightSlots.every((s) => s.status === 'TAKEN') ? 'taken' : nightSlots.some((s) => s.status === 'MISSED') ? 'missed' : 'pending'}`}>
                      {nightSlots.every((s) => s.status === 'TAKEN')
                        ? 'Completed'
                        : nightSlots.some((s) => s.status === 'MISSED')
                        ? 'Missed Window'
                        : 'Scheduled'}
                    </span>
                  )}
                </div>

                <div className="window-slots-body">
                  {nightSlots.length === 0 ? (
                    <p className="no-slot-text">No night doses required.</p>
                  ) : (
                    nightSlots.map((slot) => (
                      <div key={slot.slot_id} className={`slot-item ${slot.status.toLowerCase()}`}>
                        <div className="slot-info">
                          <div className="slot-med-name">{slot.medication_name}</div>
                          <div className="slot-med-details">
                            {slot.dosage} · {slot.intake_timing}
                          </div>
                          {slot.prescribed_by_name && (
                            <div className="slot-prescriber">
                              <Stethoscope size={11} />
                              <span>{slot.prescribed_by_name}</span>
                            </div>
                          )}
                        </div>

                        <div className="slot-action-area">
                          {slot.status === 'TAKEN' ? (
                            <span className="slot-badge taken">
                              <CheckCircle2 size={13} />
                              <span>Taken {slot.logged_at ? `at ${new Date(slot.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Today'}</span>
                            </span>
                          ) : slot.status === 'MISSED' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge missed">
                                <AlertCircle size={13} />
                                <span>Missed</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="slot-badge pending">
                                <Clock size={13} />
                                <span>Due Today</span>
                              </span>
                              {canProxy && (
                                <button
                                  type="button"
                                  className="btn-slot-mark"
                                  onClick={() => handleQuickLogDose(slot.medication_id, 'TAKEN', slot.time_window)}
                                  disabled={logDoseMutation.isPending}
                                  title="Mark this dose as taken on behalf of patient"
                                >
                                  <Check size={12} />
                                  <span>Mark Taken</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          SUBTAB 2: ACTIVE PRESCRIPTIONS
          ══════════════════════════════════════════════════ */}
      {subTab === 'prescriptions' && (
        <div className="caretaker-prescriptions-view">
          {medsLoading ? (
            <div className="skeleton-list">
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: '72px', borderRadius: '12px' }} />
              ))}
            </div>
          ) : medications.length === 0 ? (
            <div className="empty-state-container">
              <Pill size={44} className="empty-state-icon" />
              <h4>No Active Prescriptions Recorded</h4>
              <p>
                {patient.patient?.full_name} does not have any active antiepileptic medications logged in the system.
              </p>
            </div>
          ) : (
            <div className="medications-cards-grid">
              {medications.map((med: Medication) => (
                <div key={med.id} className="medication-regimen-card">
                  <div className="med-card-top">
                    <div className="med-icon-box">
                      <Pill size={20} />
                    </div>
                    <div>
                      <h4 className="med-title">{med.name}</h4>
                      {med.generic_name && (
                        <span className="med-generic-name">({med.generic_name})</span>
                      )}
                    </div>
                    <span className="med-status-pill">Active</span>
                  </div>

                  <div className="med-card-details">
                    <div className="med-detail-row">
                      <span className="detail-label">Dosage:</span>
                      <span className="detail-value">{med.dosage}</span>
                    </div>
                    <div className="med-detail-row">
                      <span className="detail-label">Frequency:</span>
                      <span className="detail-value">{med.frequency}</span>
                    </div>
                    {med.intake_timing && (
                      <div className="med-detail-row">
                        <span className="detail-label">Timing:</span>
                        <span className="detail-value">{med.intake_timing}</span>
                      </div>
                    )}
                    {med.prescribed_by_name && (
                      <div className="med-detail-row prescriber">
                        <span className="detail-label">Prescriber:</span>
                        <span className="detail-value doc-name">
                          <Stethoscope size={12} />
                          <span>{med.prescribed_by_name}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {med.notes && (
                    <div className="med-notes-box">
                      <strong>Instructions:</strong> {med.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          SUBTAB 3: DOSE ADHERENCE HISTORY LOG
          ══════════════════════════════════════════════════ */}
      {subTab === 'history' && (
        <div className="caretaker-med-history-view">
          {historyLoading ? (
            <div className="skeleton-list">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton" style={{ height: '56px', borderRadius: '10px' }} />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="empty-state-container">
              <History size={44} className="empty-state-icon" />
              <h4>No Dose Logs Found</h4>
              <p>Dose intake timestamps and compliance records will be archived here.</p>
            </div>
          ) : (
            <>
              <div className="med-history-table-wrapper">
                <table className="med-history-table">
                  <thead>
                    <tr>
                      <th>Date &amp; Time</th>
                      <th>Medication</th>
                      <th>Dose Taken</th>
                      <th>Status</th>
                      <th>Notes / Verification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="log-time-cell">
                          <div className="log-time-main">
                            {new Date(log.taken_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </div>
                          <div className="log-time-sub">
                            {new Date(log.taken_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="log-med-name">
                          <strong>{log.medication_name || 'Antiepileptic Medication'}</strong>
                        </td>
                        <td>{log.dose_taken || 'Standard Dose'}</td>
                        <td>
                          <span className={`log-status-badge ${log.status.toLowerCase()}`}>
                            {log.status === 'TAKEN' ? (
                              <>
                                <CheckCircle2 size={12} /> Taken
                              </>
                            ) : (
                              <>
                                <AlertCircle size={12} /> {log.status}
                              </>
                            )}
                          </span>
                        </td>
                        <td className="log-notes-cell">
                          {log.notes || 'Routine intake recorded.'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalLogs > 8 && (
                <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'center' }}>
                  <Pagination
                    currentPage={historyPage}
                    totalPages={Math.ceil(totalLogs / 8)}
                    onPageChange={setHistoryPage}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
