export interface ValidationErrors {
  full_name?: string;
  phone_number?: string;
  date_of_birth?: string;
  blood_type?: string;
  city?: string;
  primary_diagnosis?: string;
  emergency_contact_name?: string;
  emergency_contact_relation?: string;
  emergency_contact_phone?: string;
  specialty?: string;
  hospital_affiliation?: string;
  license_image_url?: string;
  pmdc_certificate_name?: string;

  relationship_to_patient?: string;
  crisis_phone_number?: string;
  current_password?: string;
  new_password?: string;
  confirm_password?: string;
}

export const validateField = (fieldName: keyof ValidationErrors, value: string): string => {
  const trimmed = value ? value.trim() : '';

  switch (fieldName) {
    case 'full_name': {
      if (!trimmed) return 'Full legal name is required';
      if (trimmed.length > 150) return 'Name must be 150 characters or fewer';
      return '';
    }

    case 'phone_number': {
      if (!trimmed) return '';
      const clean = trimmed.replace(/[\s-]/g, '');
      if (!/^\+?[0-9]{7,15}$/.test(clean)) {
        return 'Please enter a valid phone number (e.g. 03001234567 or +923001234567)';
      }
      return '';
    }

    case 'date_of_birth': {
      if (!trimmed) return 'Date of birth is required';
      const dateObj = new Date(trimmed);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (isNaN(dateObj.getTime())) return 'Please enter a valid date';
      if (dateObj >= today) return 'Date of birth must be a past date';
      if (dateObj < new Date('1900-01-01')) return 'Date must be after 1900';
      return '';
    }

    case 'blood_type': {
      if (!trimmed) return '';
      const normalized = trimmed.toUpperCase().replace(/^0/, 'O');
      if (!/^(A|B|AB|O)[+-]$/.test(normalized)) {
        return 'Invalid blood group. Use standard notation: O+, O-, A+, A-, B+, B-, AB+, AB-';
      }
      return '';
    }

    case 'emergency_contact_phone': {
      if (!trimmed) return '';
      const clean = trimmed.replace(/[\s-]/g, '');
      if (!/^\+?[0-9]{7,15}$/.test(clean)) {
        return 'Must be a valid phone format (e.g. 03001234567 or +923001234567)';
      }
      return '';
    }

    case 'crisis_phone_number': {
      if (!trimmed) return '';
      const clean = trimmed.replace(/[\s-]/g, '');
      if (!/^\+?[0-9]{7,15}$/.test(clean)) {
        return 'Must be a valid 24/7 crisis phone format (e.g. 03001234567 or +923001234567)';
      }
      return '';
    }

    case 'primary_diagnosis': {
      if (trimmed.length > 100) return 'Primary diagnosis must be 100 characters or fewer';
      return '';
    }

    case 'emergency_contact_name': {
      if (trimmed.length > 150) return 'Contact name must be 150 characters or fewer';
      return '';
    }

    case 'emergency_contact_relation': {
      if (trimmed.length > 100) return 'Relationship must be 100 characters or fewer';
      return '';
    }

    case 'city': {
      if (!trimmed) return '';
      if (/^\d+$/.test(trimmed)) {
        return 'City name must contain alphabetic letters (e.g. Islamabad, Lahore)';
      }
      if (!/^[a-zA-Z\s.,'-]+$/.test(trimmed)) {
        return 'City name should only contain letters and standard punctuation';
      }
      if (trimmed.length > 100) return 'City name must be 100 characters or fewer';
      return '';
    }

    case 'specialty': {
      if (trimmed.length > 100) return 'Specialty must be 100 characters or fewer';
      return '';
    }

    case 'hospital_affiliation': {
      if (trimmed.length > 200) return 'Hospital affiliation must be 200 characters or fewer';
      return '';
    }

    case 'license_image_url': {
      if (!trimmed) return '';
      if (!/^https?:\/\/.+/i.test(trimmed)) {
        return 'Must be a valid URL starting with http:// or https://';
      }
      return '';
    }

    case 'relationship_to_patient': {
      if (trimmed.length > 100) return 'Relationship must be 100 characters or fewer';
      return '';
    }

    default:
      return '';
  }
};

export function parseBackendError(err: any): { fieldErrors: ValidationErrors; generalError: string } {
  const fieldErrors: ValidationErrors = {};
  let generalError = '';

  const detail = err?.data?.detail || err?.response?.data?.detail;
  if (detail) {
    if (Array.isArray(detail)) {
      detail.forEach((item: any) => {
        const field = item.loc?.[item.loc.length - 1];
        if (field) {
          fieldErrors[field as keyof ValidationErrors] = item.msg || 'Invalid value entered';
        }
      });
    } else if (typeof detail === 'string') {
      generalError = detail;
    }
  } else if (err?.data?.error?.message) {
    generalError = err.data.error.message;
  } else if (err?.error?.message) {
    generalError = err.error.message;
  } else {
    generalError = err?.message || 'Request validation failed. Please check the highlighted fields.';
  }

  if (Object.keys(fieldErrors).length > 0 && !generalError) {
    generalError = 'Please correct the highlighted fields with red warnings below.';
  }

  return { fieldErrors, generalError };
}
