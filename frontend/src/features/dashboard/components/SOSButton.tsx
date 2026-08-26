import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Siren, Phone, X, Check, Loader2 } from 'lucide-react';
import { emergencyApi } from '../../../api/emergency';
import { getAccurateLocation } from '../../../utils/geolocation';
import { useToast } from '../../../providers/ToastProvider';
import './SOSButton.css';

/* ────────────────────────────────────────────────────
   SOS Button — High-visibility emergency trigger
   with confirmation dialog, backend wiring and idempotency.
   ──────────────────────────────────────────────────── */

type SOSState = 'idle' | 'confirming' | 'loading' | 'success' | 'error';

export function SOSButton() {
  const [state, setState] = useState<SOSState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const isSubmittingRef = useRef(false);
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const handleTrigger = () => {
    setState('confirming');
  };

  const handleConfirm = async () => {
    if (isSubmittingRef.current || state === 'loading') return;
    isSubmittingRef.current = true;
    setState('loading');
    setErrorMessage('');

    try {
      const geo = await getAccurateLocation();
      const res = await emergencyApi.triggerSOS({
        latitude: geo.latitude,
        longitude: geo.longitude,
        location_available: geo.location_available,
      });
      queryClient.invalidateQueries({ queryKey: ['emergency', 'sos-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats'] });
      setState('success');
      toast.error('Emergency SOS dispatched to response network.');

      // Automatically route to Emergency Protocol page with live active overlay
      navigate('/emergency', {
        state: {
          autoActive: res,
          coords: { lat: geo.latitude, lng: geo.longitude },
        },
      });
    } catch (err: any) {
      const msg = err.message || 'Failed to send SOS. Try calling emergency services directly.';
      setErrorMessage(msg);
      setState('error');
      toast.error(msg);
      setTimeout(() => {
        setState('idle');
        isSubmittingRef.current = false;
      }, 4000);
    }
  };

  const handleCancel = () => {
    setState('idle');
    setErrorMessage('');
  };

  return (
    <div className="sos-container" role="region" aria-label="Emergency SOS">
      <AnimatePresence mode="wait">
        {state === 'idle' && (
          <motion.button
            key="idle"
            className="sos-btn"
            onClick={handleTrigger}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            aria-label="Trigger emergency SOS alert"
          >
            <Siren size={28} />
            <span className="sos-label">SOS</span>
            <span className="sos-sublabel">Emergency Alert</span>
          </motion.button>
        )}

        {state === 'confirming' && (
          <motion.div
            key="confirm"
            className="sos-confirm"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
          >
            <p className="sos-confirm-text">Send SOS alert to your emergency contacts?</p>
            <div className="sos-confirm-actions">
              <button className="sos-confirm-yes" onClick={handleConfirm} aria-label="Confirm SOS">
                <Phone size={18} />
                Send SOS
              </button>
              <button className="sos-confirm-no" onClick={handleCancel} aria-label="Cancel SOS">
                <X size={18} />
                Cancel
              </button>
            </div>
          </motion.div>
        )}

        {state === 'loading' && (
          <motion.div
            key="loading"
            className="sos-state"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Loader2 size={32} className="animate-spin" style={{ color: 'var(--color-error)' }} />
            <span style={{ color: 'var(--color-text-main)', fontWeight: 600 }}>Sending alerts...</span>
          </motion.div>
        )}

        {state === 'success' && (
          <motion.div
            key="success"
            className="sos-state"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div style={{
              width: 48, height: 48,
              borderRadius: 'var(--radius-full)',
              background: 'var(--color-success-bg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--color-success)',
            }}>
              <Check size={24} />
            </div>
            <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 'var(--text-sm)', textAlign: 'center' }}>
              SOS sent to all contacts
            </span>
          </motion.div>
        )}

        {state === 'error' && (
          <motion.div
            key="error"
            className="sos-state"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <span style={{ color: 'var(--color-error)', fontWeight: 600, fontSize: 'var(--text-sm)', textAlign: 'center' }}>
              {errorMessage}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
