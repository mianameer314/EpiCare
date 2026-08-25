import React, { useState, useRef, useEffect } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { PhoneInput } from '../../../components/ui/PhoneInput';
import { isValidPhoneNumber } from 'react-phone-number-input';
import { authApi } from '../../../api/auth';
import type { RegisterPayload } from '../../../types/auth';
import { motion } from 'framer-motion';
import { useToast } from '../../../providers/ToastProvider';
import { FileText, UploadCloud, X, Clock, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface SignupFormProps {
  onToggleMode?: () => void;
}

export function SignupForm({ onToggleMode }: SignupFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [globalSuccess, setGlobalSuccess] = useState('');
  const isSubmittingRef = useRef(false);
  const toast = useToast();
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof RegisterPayload | 'confirm_password' | 'certificate', string>>>({});
  
  // Steps: 'form' -> 'otp' -> 'verified'
  const [step, setStep] = useState<'form' | 'otp' | 'verified'>('form');
  const [registeredEmail, setRegisteredEmail] = useState('');

  // Doctor certificate state
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [certificateBase64, setCertificateBase64] = useState<string | null>(null);
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [otpArray, setOtpArray] = useState<string[]>(Array(6).fill(''));
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [otpError, setOtpError] = useState(false);
  const [otpSuccess, setOtpSuccess] = useState(false);
  
  const [resendTimer, setResendTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  const [formData, setFormData] = useState<RegisterPayload & { confirm_password: string }>({
    full_name: '',
    email: '',
    phone_number: '',
    password: '',
    confirm_password: '',
    role: 'PATIENT',
    pmdc_number: '',
  });

  // Handle countdown timer for OTP resend
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (step === 'otp' && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    } else if (resendTimer === 0) {
      setCanResend(true);
    }
    return () => clearInterval(interval);
  }, [step, resendTimer]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name as keyof typeof fieldErrors]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handlePhoneChange = (val: string | undefined) => {
    const phoneVal = val || '';
    setFormData((prev) => ({ ...prev, phone_number: phoneVal }));
    if (fieldErrors.phone_number) {
      setFieldErrors((prev) => ({ ...prev, phone_number: undefined }));
    }
  };

  const handleFileSelection = (file: File) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setCertificateError('Only PDF, JPG, PNG, or WebP documents are allowed.');
      setCertificateFile(null);
      setCertificateBase64(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCertificateError('Document size must be under 10MB.');
      setCertificateFile(null);
      setCertificateBase64(null);
      return;
    }
    setCertificateError(null);
    setCertificateFile(file);

    const reader = new FileReader();
    reader.onload = () => {
      const b64 = reader.result as string;
      setCertificateBase64(b64);
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
  };

  const handleRemoveCertificate = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCertificateFile(null);
    setCertificateBase64(null);
    setCertificateError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Auto-focus first OTP input when step becomes 'otp'
  useEffect(() => {
    if (step === 'otp') {
      const t = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
      return () => clearTimeout(t);
    }
  }, [step]);

  const validate = () => {
    const errors: typeof fieldErrors = {};

    if (!formData.full_name.trim()) {
      errors.full_name = 'Full name is required';
    }

    if (!formData.email.trim()) {
      errors.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Please enter a valid email address';
    }

    if (!formData.phone_number) {
      errors.phone_number = 'Phone number is required';
    } else if (!isValidPhoneNumber(formData.phone_number)) {
      errors.phone_number = 'Please enter a valid phone number with country code';
    }

    if (!formData.password) {
      errors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      errors.password = 'Password must be at least 8 characters';
    }

    if (!formData.confirm_password) {
      errors.confirm_password = 'Confirm password is required';
    } else if (formData.password !== formData.confirm_password) {
      errors.confirm_password = 'Passwords do not match';
    }

    if (!formData.role) {
      errors.role = 'Please select your account role';
    }

    if (formData.role === 'DOCTOR') {
      const pmdcTrimmed = formData.pmdc_number?.trim() || '';
      if (!pmdcTrimmed) {
        errors.pmdc_number = 'PMDC registration number is required for doctors';
      } else if (!/^(?:PMDC-|PMC-)?(?:\d{3,8}(?:-\d{1,3})?-[A-Za-z0-9]{1,5}|\d{4,8}|[A-Za-z]{2,4}-\d{3,8}(?:-[A-Za-z0-9]{1,5})?)$/i.test(pmdcTrimmed)) {
        errors.pmdc_number = 'Invalid PMDC format. Valid examples: 12345-P, 123456-M, 12345-01-D, 5287-AJK';
      }

      if (!certificateBase64) {
        errors.certificate = 'PMDC License document or Doctor ID card is required';
        setCertificateError('PMDC License document or Doctor ID card is required for verification.');
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError('');
    setGlobalSuccess('');

    if (!validate()) return;

    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsLoading(true);
    try {
      const payload: RegisterPayload = {
        full_name: formData.full_name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone_number: formData.phone_number,
        password: formData.password,
        role: formData.role,
      };

      if (formData.role === 'DOCTOR' && formData.pmdc_number?.trim()) {
        payload.pmdc_number = formData.pmdc_number.trim();
        payload.certificate_base64 = certificateBase64;
        payload.certificate_name = certificateFile?.name || 'doctor-license.pdf';
      }

      await authApi.register(payload);
      setRegisteredEmail(payload.email);
      setStep('otp');
      setResendTimer(60);
      setCanResend(false);
      setGlobalSuccess('Registration successful! Verification code sent to your email.');
      toast.success('Registration successful! Verification code sent to your email.');
    } catch (err: any) {
      const errData = err.response?.data;
      let errorMsg = 'Registration failed. Please check your information and try again.';
      const newFieldErrors: typeof fieldErrors = {};

      const errorObj = errData?.error || errData?.detail?.error;
      const errorCode = errorObj?.code || '';
      const serverMsg = errorObj?.message || (typeof errData?.detail === 'string' ? errData.detail : errData?.message || '');

      const lowerMsg = (serverMsg || errorCode).toLowerCase();

      if (errorCode === 'EMAIL_ALREADY_REGISTERED' || lowerMsg.includes('email')) {
        errorMsg = 'This email address is already registered. Please sign in or use another email.';
        newFieldErrors.email = 'Email already registered';
      } else if (errorCode === 'PHONE_ALREADY_REGISTERED' || lowerMsg.includes('phone')) {
        errorMsg = 'This phone number is already registered. Please use another phone number.';
        newFieldErrors.phone_number = 'Phone number already registered';
      } else if (errorCode === 'PMDC_ALREADY_REGISTERED' || lowerMsg.includes('pmdc')) {
        errorMsg = 'This PMDC number is already registered. Please verify your PMDC registration.';
        newFieldErrors.pmdc_number = 'PMDC number already registered';
      } else if (serverMsg) {
        errorMsg = serverMsg;
      } else if (Array.isArray(errData?.detail)) {
        errorMsg = errData.detail.map((d: any) => d.msg).join(', ');
      }

      setFieldErrors(newFieldErrors);
      setGlobalError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const submitVerification = async (otpCode: string) => {
    if (otpCode.length !== 6 || isLoading || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setIsLoading(true);
    setGlobalError('');
    setOtpError(false);
    try {
      await authApi.verifyEmail({ email: registeredEmail, otp: otpCode });
      setOtpSuccess(true);
      setGlobalSuccess('Verification successful! Finalizing account...');
      toast.success('Email verified successfully!');
      setTimeout(() => {
        setStep('verified');
      }, 700);
    } catch (err: any) {
      setOtpError(true);
      const detail = err.response?.data?.detail;
      const msg =
        (typeof detail === 'object' ? detail?.error?.message : detail) ||
        err.response?.data?.message ||
        'Invalid or expired verification code. Please try again.';
      setGlobalError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otpArray];
    newOtp[index] = value.slice(-1);
    setOtpArray(newOtp);
    setOtpError(false);

    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((digit) => digit !== '')) {
      submitVerification(newOtp.join(''));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpArray[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pasted)) {
      const digits = pasted.split('');
      setOtpArray(digits);
      otpInputRefs.current[5]?.focus();
      submitVerification(pasted);
    }
  };

  const handleResendOtp = async () => {
    if (!canResend || isLoading) return;
    setIsLoading(true);
    setGlobalError('');
    setGlobalSuccess('');
    setOtpError(false);
    try {
      await authApi.resendOtp({ email: registeredEmail });
      setGlobalSuccess('A fresh verification code has been sent to your email.');
      toast.success('New verification code sent to your email.');
      setResendTimer(60);
      setCanResend(false);
      setOtpArray(Array(6).fill(''));
      otpInputRefs.current[0]?.focus();
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      const msg =
        (typeof detail === 'object' ? detail?.error?.message : detail) ||
        err.response?.data?.message ||
        'Failed to resend verification code.';
      setGlobalError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // STEP 3A: DOCTOR VERIFICATION PENDING SCREEN
  if (step === 'verified' && formData.role === 'DOCTOR') {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="doctor-pending-screen"
      >
        <div className="doctor-pending-icon-wrapper">
          <div className="doctor-pending-icon-pulse">
            <Clock size={34} />
          </div>
        </div>

        <div className="doctor-pending-status-badge">
          <ShieldAlert size={13} />
          <span>Pending Clinical Review</span>
        </div>

        <h2 style={{ fontSize: '1.6rem', color: '#1e3d2b', margin: '0 0 6px 0', fontWeight: 800 }}>
          Verification Submitted
        </h2>

        <p style={{ color: '#6b7c72', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 16px 0', maxWidth: '380px' }}>
          Your email has been confirmed. Your PMDC credentials and doctor card documentation have been forwarded to the <strong>EpiCare Medical Administration</strong> for review.
        </p>

        <div className="doctor-pending-details-box">
          <div className="doctor-pending-row">
            <span className="doctor-pending-label">Doctor Name</span>
            <span className="doctor-pending-val">Dr. {formData.full_name}</span>
          </div>
          <div className="doctor-pending-row">
            <span className="doctor-pending-label">PMDC License #</span>
            <span className="doctor-pending-val">{formData.pmdc_number}</span>
          </div>
          {certificateFile && (
            <div className="doctor-pending-row">
              <span className="doctor-pending-label">Uploaded Document</span>
              <span className="doctor-pending-val" style={{ maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {certificateFile.name}
              </span>
            </div>
          )}
          <div className="doctor-pending-row">
            <span className="doctor-pending-label">Approval Status</span>
            <span className="doctor-pending-val" style={{ color: '#d97706', display: 'flex', alignItems: 'center', gap: '4px' }}>
              ● Awaiting Admin Review
            </span>
          </div>
        </div>

        <p style={{ fontSize: '0.78rem', color: '#88988e', margin: '0 0 20px 0', maxWidth: '360px', lineHeight: 1.4 }}>
          You will receive an official approval email as soon as your medical license is verified. You can then sign in to access your Clinical Workspace.
        </p>

        {onToggleMode && (
          <Button onClick={onToggleMode} className="w-full">
            Proceed to Sign In
          </Button>
        )}
      </motion.div>
    );
  }

  // STEP 3B: PATIENT / CARETAKER VERIFIED SCREEN
  if (step === 'verified') {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="auth-success-screen"
        style={{ textAlign: 'center', padding: '40px 20px' }}
      >
        <div style={{ fontSize: '3rem', color: 'var(--color-primary, #1b4332)', marginBottom: '16px' }}>
          <CheckCircle2 size={56} style={{ color: '#2d5a3f', margin: '0 auto' }} />
        </div>
        <h2 style={{ fontSize: '1.8rem', marginBottom: '8px', color: 'var(--color-primary-dark, #0f2b19)' }}>
          Account Verified!
        </h2>
        <p style={{ color: 'var(--color-text-muted, #555)', marginBottom: '24px', lineHeight: 1.6 }}>
          Your email has been confirmed and your EpiCare account is active.<br />
          You can now switch to <strong>Sign In</strong> to access your dashboard.
        </p>
        {onToggleMode && (
          <Button onClick={onToggleMode} className="w-full">
            Proceed to Sign In
          </Button>
        )}
      </motion.div>
    );
  }

  // STEP 2: OTP VERIFICATION SCREEN
  if (step === 'otp') {
    return (
      <div className="auth-form" style={{ textAlign: 'center' }}>
        <div className="auth-form-header">
          <h2>Verify Your Email</h2>
          <p style={{ fontSize: '0.9rem', color: '#6b7c72', marginTop: '6px' }}>
            Enter the 6-digit verification code sent to<br/><strong>{registeredEmail}</strong>
          </p>
        </div>

        {globalError && (
          <div className="auth-error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {globalError}
          </div>
        )}
        
        {globalSuccess && (
          <div className="auth-success-banner" role="alert" style={{ background: 'rgba(46, 204, 113, 0.1)', color: '#27ae60', padding: '12px', borderRadius: '8px', marginBottom: '16px', border: '1px solid rgba(46, 204, 113, 0.3)', fontSize: '0.9rem' }}>
            {globalSuccess}
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); submitVerification(otpArray.join('')); }}>
          <div className="otp-container">
            {otpArray.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => { otpInputRefs.current[idx] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleOtpChange(idx, e.target.value)}
                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                onPaste={handleOtpPaste}
                disabled={isLoading || otpSuccess}
                className={`otp-digit-input ${otpError ? 'error' : ''} ${otpSuccess ? 'success' : ''}`}
                autoComplete="one-time-code"
                aria-label={`Verification digit ${idx + 1}`}
              />
            ))}
          </div>

          <Button type="submit" isLoading={isLoading} className="w-full" disabled={otpSuccess}>
            {otpSuccess ? 'Verified ✓' : 'Confirm OTP'}
          </Button>

          <div style={{ marginTop: '20px', fontSize: '0.9rem', color: '#6b7c72' }}>
            Didn't receive the code?{' '}
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={!canResend || isLoading || otpSuccess}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: canResend ? '#2d5a3f' : '#88988e',
                fontWeight: '700',
                cursor: canResend ? 'pointer' : 'default',
                textDecoration: canResend ? 'underline' : 'none',
              }}
            >
              {canResend ? 'Resend Code' : `Resend in ${resendTimer}s`}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // STEP 1: INITIAL REGISTRATION FORM
  return (
    <form onSubmit={handleSubmit} className="auth-form" noValidate>
      <div className="auth-form-header">
        <h2>Create an account</h2>
        <p>Sign up to start organizing and tracking your neurology data.</p>
      </div>

      {globalError && (
        <div className="auth-error-banner" role="alert">
          {globalError}
        </div>
      )}

      <div className="auth-form-row">
        <Input
          id="full_name"
          name="full_name"
          label="Full Name"
          value={formData.full_name}
          onChange={handleChange}
          error={fieldErrors.full_name}
          placeholder="Enter Your Full Name"
          required
        />
        <Input
          id="email"
          name="email"
          type="email"
          label="Email Address"
          value={formData.email}
          onChange={handleChange}
          error={fieldErrors.email}
          placeholder="Enter Your Email Address"
          required
        />
      </div>

      <div className="auth-form-row">
        <PhoneInput
          id="phone_number"
          label="Phone Number"
          value={formData.phone_number}
          onChange={handlePhoneChange}
          error={fieldErrors.phone_number}
          required
        />
        <Select
          id="role"
          name="role"
          label="I am a"
          value={formData.role}
          onChange={(val) => {
            setFormData((prev) => ({ ...prev, role: val as RegisterPayload['role'] }));
            if (fieldErrors.role) {
              setFieldErrors((prev) => ({ ...prev, role: undefined }));
            }
          }}
          error={fieldErrors.role}
          options={[
            { value: 'PATIENT', label: 'Patient' },
            { value: 'CARETAKER', label: 'Caretaker / Family' },
            { value: 'DOCTOR', label: 'Neurologist / Doctor' },
          ]}
        />
      </div>

      {formData.role === 'DOCTOR' && (
        <>
          <div className="auth-form-row">
            <Input
              id="pmdc_number"
              name="pmdc_number"
              label="PMDC Registration Number"
              value={formData.pmdc_number || ''}
              onChange={handleChange}
              error={fieldErrors.pmdc_number}
              placeholder="12345-P"
              required
            />
          </div>

          <div className="pmdc-upload-section">
            <label className="pmdc-upload-label">
              <span>PMDC Certificate / Doctor ID Card</span>
              <span className="pmdc-required-star">*</span>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
              id="pmdc_file_input"
            />

            {!certificateFile ? (
              <div 
                className={`pmdc-dropzone ${certificateError || fieldErrors.certificate ? 'has-error' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileSelection(file);
                }}
              >
                <UploadCloud size={28} className="pmdc-dropzone-icon" />
                <span className="pmdc-dropzone-text">Click or Drag & Drop Doctor Card / PMDC Certificate</span>
                <span className="pmdc-dropzone-subtext">PDF, JPG, PNG, or WebP up to 10MB (Required for Admin Approval)</span>
              </div>
            ) : (
              <div className="pmdc-selected-card">
                <div className="pmdc-selected-info">
                  <FileText size={22} style={{ color: '#166534', flexShrink: 0 }} />
                  <div className="pmdc-file-details">
                    <span className="pmdc-file-name" title={certificateFile.name}>
                      {certificateFile.name}
                    </span>
                    <span className="pmdc-file-size">
                      {(certificateFile.size / 1024 / 1024).toFixed(2)} MB • Ready for submission
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="pmdc-remove-btn"
                  onClick={handleRemoveCertificate}
                  title="Remove document"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {(certificateError || fieldErrors.certificate) && (
              <span className="pmdc-error-msg">
                {certificateError || fieldErrors.certificate}
              </span>
            )}
          </div>
        </>
      )}

      <div className="auth-form-row">
        <Input
          id="password"
          name="password"
          type="password"
          label="Password"
          value={formData.password}
          onChange={handleChange}
          error={fieldErrors.password}
          placeholder="••••••••"
          required
        />
        <Input
          id="confirm_password"
          name="confirm_password"
          type="password"
          label="Confirm Password"
          value={formData.confirm_password}
          onChange={handleChange}
          error={fieldErrors.confirm_password}
          placeholder="••••••••"
          required
        />
      </div>

      <div className="auth-form-actions">
        <Button type="submit" isLoading={isLoading} className="w-full">
          Send OTP
        </Button>

        {onToggleMode && (
          <div className="auth-switch-text">
            Already have an account?{' '}
            <a onClick={onToggleMode}>Sign in</a>
          </div>
        )}
      </div>
    </form>
  );
}
