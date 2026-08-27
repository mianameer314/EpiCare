import React, { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Siren, MapPin, CheckCircle2, ExternalLink } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { emergencyApi, type SosEvent } from '../../api/emergency';

/* ────────────────────────────────────────────────────
   Audio Emergency Tone Synthesizer & Siren Loop
   ──────────────────────────────────────────────────── */
let sharedGlobalAudioCtx: AudioContext | null = null;
let globalEmergencyAlarmInterval: ReturnType<typeof setInterval> | null = null;

function getGlobalAudioContext(): AudioContext | null {
  try {
    if (!sharedGlobalAudioCtx && typeof window !== 'undefined') {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        sharedGlobalAudioCtx = new AudioCtxClass();
      }
    }
    return sharedGlobalAudioCtx;
  } catch {
    return null;
  }
}

if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    try {
      if (!sharedGlobalAudioCtx) {
        const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxClass) {
          sharedGlobalAudioCtx = new AudioCtxClass();
        }
      }
      if (sharedGlobalAudioCtx && sharedGlobalAudioCtx.state === 'suspended') {
        sharedGlobalAudioCtx.resume().catch(() => { });
      }
    } catch {
      // Ignored
    }
  };
  window.addEventListener('click', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  window.addEventListener('touchstart', unlockAudio, { once: true });
}

function playGlobalEmergencyBeep() {
  try {
    const audioCtx = getGlobalAudioContext();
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

    // Urgent high-pitch medical siren pattern
    playTone(950, 0.0, 0.25);
    playTone(1300, 0.3, 0.35);
    playTone(950, 0.7, 0.25);
    playTone(1300, 1.0, 0.45);
  } catch {
    // Audio context fallback
  }
}

function startGlobalEmergencyAlarmLoop() {
  if (globalEmergencyAlarmInterval) return;
  playGlobalEmergencyBeep();
  globalEmergencyAlarmInterval = setInterval(() => {
    playGlobalEmergencyBeep();
  }, 1800);
}

function stopGlobalEmergencyAlarmLoop() {
  if (globalEmergencyAlarmInterval) {
    clearInterval(globalEmergencyAlarmInterval);
    globalEmergencyAlarmInterval = null;
  }
  if (sharedGlobalAudioCtx) {
    try {
      sharedGlobalAudioCtx.close().catch(() => { });
    } catch { }
    sharedGlobalAudioCtx = null;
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

function markSosDismissed(id: number): void {
  dismissedSet.add(id);
  try {
    sessionStorage.setItem('epicare_dismissed_sos', JSON.stringify(Array.from(dismissedSet)));
  } catch { }
}

export const GlobalSOSAlertListener: React.FC = () => {
  const { user } = useAuth();
  const [activeAlert, setActiveAlert] = useState<SosEvent | null>(null);
  const userRole = user?.role?.toUpperCase();
  const isAuthorizedRole = userRole === 'CARETAKER' || userRole === 'DOCTOR';
  const hasFiredNotification = useRef<Set<number>>(new Set());

  // Automatically request native notification permission on load
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && isAuthorizedRole) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => { });
      }
    }
  }, [isAuthorizedRole]);

  // Real-time polling across all patient SOS events (every 3s)
  const { data: sosEventsData } = useQuery({
    queryKey: ['global', 'live-sos-events'],
    queryFn: () => emergencyApi.getSOSEvents({ limit: 5 }),
    enabled: isAuthorizedRole,
    refetchInterval: 3000,
  });

  useEffect(() => {
    if (!isAuthorizedRole) {
      if (activeAlert) {
        setActiveAlert(null);
        stopGlobalEmergencyAlarmLoop();
      }
      return;
    }

    if (sosEventsData?.items?.length) {
      const now = Date.now();
      // Find the most recent active event within the last 15 minutes that is not dismissed
      const active = sosEventsData.items.find((item: SosEvent) => {
        const triggeredTime = new Date(item.triggered_at).getTime();
        return (now - triggeredTime < 15 * 60 * 1000) && !isSosDismissed(item.id);
      });

      if (active) {
        if (!activeAlert || activeAlert.id !== active.id) {
          setActiveAlert(active);
          startGlobalEmergencyAlarmLoop();

          // Trigger native OS Desktop/Mobile banner notification
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            if (!hasFiredNotification.current.has(active.id)) {
              hasFiredNotification.current.add(active.id);
              try {
                const notif = new Notification('🚨 SEIZURE SOS EMERGENCY ALERT', {
                  body: `A patient triggered an emergency seizure SOS! Tap to open live GPS location & first-aid protocol.`,
                  icon: '/favicon.ico',
                  requireInteraction: true,
                  tag: `epicare-sos-${active.id}`,
                });
                notif.onclick = () => {
                  window.focus();
                  notif.close();
                };
              } catch {
                // Ignore notification error
              }
            }
          }
        }
      } else if (activeAlert) {
        setActiveAlert(null);
        stopGlobalEmergencyAlarmLoop();
      }
    } else if (activeAlert) {
      setActiveAlert(null);
      stopGlobalEmergencyAlarmLoop();
    }
  }, [sosEventsData, activeAlert, isAuthorizedRole]);

  // Clean up alarm on unmount
  useEffect(() => {
    return () => {
      stopGlobalEmergencyAlarmLoop();
    };
  }, []);

  const handleAcknowledge = () => {
    if (activeAlert) {
      markSosDismissed(activeAlert.id);
      setActiveAlert(null);
    }
    stopGlobalEmergencyAlarmLoop();
  };

  if (!activeAlert) return null;

  return (
    <div className="emergency-alert-overlay" role="alertdialog" aria-modal="true">
      <div className="emergency-alert-card">
        <div className="emergency-alert-header">
          <h2>
            <Siren className="animate-spin" size={28} />
            <span>CRITICAL SEIZURE SOS BROADCAST</span>
          </h2>
          <p className="emergency-alert-subtitle">
            Immediate Caregiver &amp; Clinical Action Required
          </p>
        </div>

        <div className="emergency-alert-body">
          <div className="emergency-alert-meta-box">
            <div>
              <span className="meta-box-label">Emergency Event ID:</span>
              <div className="meta-box-val">#{activeAlert.id}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="meta-box-label">Time of Trigger:</span>
              <div className="meta-box-val red">
                {new Date(activeAlert.triggered_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>
          </div>

          {activeAlert.latitude && activeAlert.longitude ? (
            <div className="emergency-location-box">
              <div className="emergency-location-content">
                <div className="location-tag-info">
                  <MapPin size={20} color="#dc2626" />
                  <div>
                    <div className="location-tag-title">Patient Live Location Tagged</div>
                    <div className="location-tag-sub">Instant 1-tap turn-by-turn navigation</div>
                  </div>
                </div>
                <a
                  href={`https://maps.google.com/?q=${activeAlert.latitude},${activeAlert.longitude}`}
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
            <div className="first-aid-header-label">🛡️ EPILEPSY FIRST-AID PROTOCOL:</div>
            <ul className="first-aid-bullets">
              <li>Ease the patient gently onto their side (recovery position) to keep airway clear.</li>
              <li>Clear all sharp, hard, or dangerous objects away from them.</li>
              <li>Do NOT restrain movement and do NOT place anything in their mouth.</li>
              <li>If seizure lasts longer than 5 minutes, immediately call local emergency services (911).</li>
            </ul>
          </div>

          <div className="emergency-alert-footer">
            <button
              type="button"
              className="btn-emergency-ack"
              onClick={handleAcknowledge}
            >
              <CheckCircle2 size={18} />
              <span>I Acknowledge &amp; Am Responding to this Seizure</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
