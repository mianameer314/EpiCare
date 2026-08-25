import { useState, useEffect, type FormEvent } from 'react';
import { Lock, AlertCircle, Loader2 } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { apiClient } from '../../../api/client';
import { useToast } from '../../../providers/ToastProvider';
import type { ValidationErrors } from '../utils/validation';

interface PasswordSecurityCardProps {
  onDirtyChange?: (isDirty: boolean) => void;
}

export function PasswordSecurityCard({ onDirtyChange }: PasswordSecurityCardProps) {
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});

  const isPasswordDirty = Boolean(currentPassword || newPassword || confirmPassword);
  const isPasswordValid = Boolean(
    currentPassword.trim() &&
    newPassword.length >= 8 &&
    confirmPassword &&
    newPassword === confirmPassword
  );

  useEffect(() => {
    onDirtyChange?.(isPasswordDirty);
  }, [isPasswordDirty, onDirtyChange]);

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPassError('');
    setErrors((prev) => ({ ...prev, current_password: '', new_password: '', confirm_password: '' }));

    if (!currentPassword) {
      setErrors((prev) => ({ ...prev, current_password: 'Enter your current password' }));
      return;
    }
    if (newPassword.length < 8) {
      setErrors((prev) => ({ ...prev, new_password: 'New password must be at least 8 characters long' }));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrors((prev) => ({ ...prev, confirm_password: 'New passwords do not match' }));
      return;
    }

    setIsChangingPass(true);
    try {
      await apiClient.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrors({});
    } catch (err: any) {
      setPassError(err.message || 'Failed to update password. Verify your current password.');
    } finally {
      setIsChangingPass(false);
    }
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--space-6)' }}>
      <div className="bento-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Lock size={18} style={{ color: 'var(--color-primary)' }} />
          <h3>Security & Password Update</h3>
        </div>
      </div>

      {passError && (
        <div className="auth-error-banner" style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> <span>{passError}</span>
        </div>
      )}

      <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <Input
          id="current_pass"
          type="password"
          label="Current Password"
          required
          value={currentPassword}
          error={errors.current_password}
          onChange={(e) => {
            setCurrentPassword(e.target.value);
            setErrors((prev) => ({ ...prev, current_password: '' }));
          }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
          <Input
            id="new_pass"
            type="password"
            label="New Password"
            placeholder="Min 8 characters"
            required
            value={newPassword}
            error={errors.new_password}
            onChange={(e) => {
              const val = e.target.value;
              setNewPassword(val);
              setErrors((prev) => ({ ...prev, new_password: val.length < 8 ? 'Password must be at least 8 characters' : '' }));
            }}
          />
          <Input
            id="confirm_pass"
            type="password"
            label="Confirm New Password"
            required
            value={confirmPassword}
            error={errors.confirm_password}
            onChange={(e) => {
              const val = e.target.value;
              setConfirmPassword(val);
              setErrors((prev) => ({ ...prev, confirm_password: val !== newPassword ? 'Passwords do not match' : '' }));
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
          <button
            type="submit"
            className="btn btn-outline btn-md"
            disabled={isChangingPass || !isPasswordValid}
            style={{
              opacity: !isPasswordValid && !isChangingPass ? 0.5 : 1,
              cursor: !isPasswordValid && !isChangingPass ? 'not-allowed' : 'pointer',
            }}
          >
            {isChangingPass ? <Loader2 size={14} className="animate-spin" /> : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
