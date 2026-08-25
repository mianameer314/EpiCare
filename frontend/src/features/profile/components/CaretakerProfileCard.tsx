import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake, AlertCircle, Loader2, Save } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { usersApi, type CaretakerProfileData } from '../../../api/users';
import { useToast } from '../../../providers/ToastProvider';
import { validateField, parseBackendError, type ValidationErrors } from '../utils/validation';
import { isCaretakerDirtyCheck } from '../utils/profileUtils';

interface CaretakerProfileCardProps {
  initialProfile?: CaretakerProfileData | null;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function CaretakerProfileCard({
  initialProfile,
  onDirtyChange,
}: CaretakerProfileCardProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [caretakerForm, setCaretakerForm] = useState<CaretakerProfileData>({
    relationship_to_patient: '',
    crisis_phone_number: '',
  });

  const [profileError, setProfileError] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});

  useEffect(() => {
    if (initialProfile) {
      setCaretakerForm((prev) => ({ ...prev, ...initialProfile }));
    }
  }, [initialProfile]);

  const isCaretakerDirty = useMemo(() => {
    return isCaretakerDirtyCheck(initialProfile, caretakerForm);
  }, [initialProfile, caretakerForm]);

  useEffect(() => {
    onDirtyChange?.(isCaretakerDirty);
  }, [isCaretakerDirty, onDirtyChange]);

  const updateCaretakerMutation = useMutation({
    mutationFn: (data: CaretakerProfileData) => usersApi.updateCaretakerProfile(data),
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(['profile', 'caretaker'], updatedProfile);
      queryClient.invalidateQueries({ queryKey: ['profile', 'caretaker'] });
      toast.success('Caregiver details updated successfully!');
      setProfileError('');
      setErrors({});
    },
    onError: (err: any) => {
      const { fieldErrors, generalError } = parseBackendError(err);
      setErrors(fieldErrors);
      setProfileError(generalError);
    },
  });

  const handleCaretakerSubmit = (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');

    const formErrors: ValidationErrors = {
      relationship_to_patient: validateField('relationship_to_patient', caretakerForm.relationship_to_patient || ''),
      crisis_phone_number: validateField('crisis_phone_number', caretakerForm.crisis_phone_number || ''),
    };

    const activeErrors = Object.entries(formErrors).filter(([_, msg]) => !!msg);
    if (activeErrors.length > 0) {
      setErrors(formErrors);
      setProfileError('Please correct the highlighted fields with red warnings below.');
      return;
    }

    setErrors({});
    updateCaretakerMutation.mutate({
      relationship_to_patient: caretakerForm.relationship_to_patient?.trim() || null,
      crisis_phone_number: caretakerForm.crisis_phone_number?.trim() || null,
    });
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <HeartHandshake size={18} style={{ color: 'var(--color-primary)' }} />
          <h3>Caregiver Emergency Information</h3>
        </div>
      </div>

      {profileError && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{profileError}</span>
        </div>
      )}

      <form onSubmit={handleCaretakerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
          <Input
            id="care_relation"
            label="Relationship to Patient"
            placeholder="e.g. Mother, Spouse, Guardian, Home Nurse"
            value={caretakerForm.relationship_to_patient || ''}
            error={errors.relationship_to_patient}
            onChange={(e) => {
              const val = e.target.value;
              setCaretakerForm(p => ({ ...p, relationship_to_patient: val }));
              setErrors(prev => ({ ...prev, relationship_to_patient: validateField('relationship_to_patient', val) }));
            }}
          />
          <Input
            id="care_crisis_phone"
            label="24/7 Emergency Crisis Contact Number"
            placeholder="e.g. +923001234567"
            value={caretakerForm.crisis_phone_number || ''}
            error={errors.crisis_phone_number}
            onChange={(e) => {
              const val = e.target.value;
              setCaretakerForm(p => ({ ...p, crisis_phone_number: val }));
              setErrors(prev => ({ ...prev, crisis_phone_number: validateField('crisis_phone_number', val) }));
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
          <button
            type="submit"
            className="btn btn-primary btn-md"
            disabled={updateCaretakerMutation.isPending || !isCaretakerDirty}
            style={{
              opacity: !isCaretakerDirty && !updateCaretakerMutation.isPending ? 0.5 : 1,
              cursor: !isCaretakerDirty && !updateCaretakerMutation.isPending ? 'not-allowed' : 'pointer',
            }}
          >
            {updateCaretakerMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>Save Caregiver Info</span>
          </button>
        </div>
      </form>
    </div>
  );
}
