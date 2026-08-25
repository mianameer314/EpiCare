import type {
  PatientProfileData,
  DoctorProfileData,
  CaretakerProfileData,
} from '../../../api/users';
import type { User } from '../../../types/auth';

export interface MissingFieldItem {
  id: string;
  label: string;
  category: 'clinical' | 'emergency' | 'account';
}

export function areArraysEqual<T>(a?: T[] | null, b?: T[] | null): boolean {
  if (a === b) return true;
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function computeProfileCompletion(
  role?: string,
  user?: User | null,
  patient?: PatientProfileData,
  doctor?: DoctorProfileData,
  caretaker?: CaretakerProfileData
): { percentage: number; missingFields: MissingFieldItem[]; completedCount: number; totalCount: number } {
  const missing: MissingFieldItem[] = [];
  let total = 0;
  let filled = 0;

  // Common User fields
  total += 2;
  if (user?.full_name?.trim()) filled++; else missing.push({ id: 'acc_name', label: 'Full Legal Name', category: 'account' });
  if (user?.phone_number?.trim()) filled++; else missing.push({ id: 'acc_phone', label: 'Contact Phone Number', category: 'account' });

  if (role === 'PATIENT') {
    // 1. Date of Birth (check not default today)
    total++;
    const isDefaultDob = patient?.date_of_birth && new Date(patient.date_of_birth).toDateString() === new Date().toDateString();
    if (patient?.date_of_birth && !isDefaultDob) filled++; else missing.push({ id: 'p_dob', label: 'Date of Birth', category: 'clinical' });

    // 2. Gender
    total++;
    if (patient?.gender) filled++; else missing.push({ id: 'p_gender', label: 'Gender', category: 'clinical' });

    // 3. Blood Group
    total++;
    if (patient?.blood_type?.trim()) filled++; else missing.push({ id: 'p_blood', label: 'Blood Group', category: 'clinical' });

    // 4. City / Location
    total++;
    if (patient?.city?.trim()) filled++; else missing.push({ id: 'p_city', label: 'City / Location', category: 'clinical' });

    // 5. Primary Diagnosis
    total++;
    if (patient?.primary_diagnosis?.trim()) filled++; else missing.push({ id: 'p_diag', label: 'Primary Diagnosis / Seizure Type', category: 'clinical' });

    // 6. Emergency Contact Name
    total++;
    if (patient?.emergency_contact_name?.trim()) filled++; else missing.push({ id: 'p_em_name', label: 'Emergency Contact Name', category: 'emergency' });

    // 7. Emergency Contact Phone
    total++;
    if (patient?.emergency_contact_phone?.trim()) filled++; else missing.push({ id: 'p_em_phone', label: 'Emergency Contact Phone', category: 'emergency' });

    // 8. Emergency Contact Relation
    total++;
    if (patient?.emergency_contact_relation?.trim()) filled++; else missing.push({ id: 'p_em_rel', label: 'Emergency Contact Relation', category: 'emergency' });

    // 9. Known Seizure Triggers
    total++;
    if (patient?.known_triggers && patient.known_triggers.length > 0) filled++; else missing.push({ id: 'p_triggers', label: 'Known Seizure Triggers', category: 'clinical' });
  } else if (role === 'DOCTOR') {
    const addDoctorField = (condition: boolean, id: string, label: string) => {
      total++;
      if (condition) filled++; else missing.push({ id, label, category: 'clinical' });
    };

    addDoctorField(Boolean(doctor?.pmdc_number?.trim()), 'doc_pmdc', 'PMDC License Number');
    addDoctorField(Boolean(doctor?.specialty?.trim()), 'doc_spec', 'Clinical Specialty');
    addDoctorField(Boolean(doctor?.gender?.trim()), 'doc_gender', 'Gender');
    addDoctorField(Boolean(doctor?.hospital_affiliation?.trim()), 'doc_hosp', 'Hospital / Clinic Affiliation');
    addDoctorField(Boolean(doctor?.profile_photo_path?.trim() || user?.profile_photo_available || user?.profile_photo_url || user?.profile_photo_path?.trim()), 'acc_photo', 'Profile Photo');
    addDoctorField(Boolean(doctor?.pmdc_certificate_path?.trim() || doctor?.license_image_url?.trim()), 'doc_certificate', 'PMDC Verification Certificate');
    addDoctorField(doctor?.years_of_experience !== undefined && doctor?.years_of_experience !== null, 'doc_exp', 'Years of Experience');
    addDoctorField(doctor?.consultation_fee !== undefined && doctor?.consultation_fee !== null && String(doctor.consultation_fee).trim() !== '', 'doc_fee', 'Consultation Fee');
    addDoctorField(Boolean(doctor?.languages_spoken?.length), 'doc_languages', 'Languages Spoken');
    addDoctorField(Boolean((doctor?.available_day_start && doctor?.available_day_end) || doctor?.available_days?.length), 'doc_days', 'Available Days');
    addDoctorField(Boolean((doctor?.available_time_start && doctor?.available_time_end) || doctor?.available_times?.length), 'doc_times', 'Available Times');
    addDoctorField(Boolean(doctor?.consultation_types?.length), 'doc_types', 'Consultation Types');
    addDoctorField(Boolean(doctor?.bio?.trim()), 'doc_bio', 'Professional Bio');
  } else if (role === 'CARETAKER') {
    total++;
    if (caretaker?.relationship_to_patient?.trim()) filled++; else missing.push({ id: 'care_relation', label: 'Relationship to Patient', category: 'emergency' });

    total++;
    if (caretaker?.crisis_phone_number?.trim()) filled++; else missing.push({ id: 'care_crisis_phone', label: '24/7 Crisis Call Number', category: 'emergency' });
  }

  const percentage = total === 0 ? 100 : Math.min(100, Math.round((filled / total) * 100));
  return { percentage, missingFields: missing, completedCount: filled, totalCount: total };
}

export function isPatientDirtyCheck(
  initial?: PatientProfileData | null,
  current?: PatientProfileData
): boolean {
  if (!initial || !current) return false;
  return (
    (initial.date_of_birth || '').trim() !== (current.date_of_birth || '').trim() ||
    (initial.blood_type || '').trim() !== (current.blood_type || '').trim() ||
    (initial.city || '').trim() !== (current.city || '').trim() ||
    (initial.primary_diagnosis || '').trim() !== (current.primary_diagnosis || '').trim() ||
    (initial.emergency_contact_name || '').trim() !== (current.emergency_contact_name || '').trim() ||
    (initial.emergency_contact_phone || '').trim() !== (current.emergency_contact_phone || '').trim() ||
    (initial.emergency_contact_relation || '').trim() !== (current.emergency_contact_relation || '').trim() ||
    (initial.gender || 'Male').trim() !== (current.gender || 'Male').trim() ||
    (initial.notes || '').trim() !== (current.notes || '').trim() ||
    (initial.timezone || '').trim() !== (current.timezone || '').trim() ||
    !areArraysEqual(initial.known_triggers, current.known_triggers)
  );
}

export function isDoctorDirtyCheck(
  initial?: DoctorProfileData | null,
  current?: DoctorProfileData,
  pendingCertificateFile?: File | null,
  removePendingCertificate?: boolean
): boolean {
  if (!initial || !current) return false;
  return (
    (initial.specialty || 'Neurologist') !== (current.specialty || 'Neurologist') ||
    (initial.gender || '') !== (current.gender || '') ||
    (initial.hospital_affiliation || '') !== (current.hospital_affiliation || '') ||
    (initial.years_of_experience ?? '') !== (current.years_of_experience ?? '') ||
    String(initial.consultation_fee ?? '') !== String(current.consultation_fee ?? '') ||
    (initial.bio || '') !== (current.bio || '') ||
    (initial.available_day_start || '') !== (current.available_day_start || '') ||
    (initial.available_day_end || '') !== (current.available_day_end || '') ||
    (initial.available_time_start || '') !== (current.available_time_start || '') ||
    (initial.available_time_end || '') !== (current.available_time_end || '') ||
    !areArraysEqual(initial.available_days, current.available_days) ||
    !areArraysEqual(initial.available_times, current.available_times) ||
    !areArraysEqual(initial.languages_spoken, current.languages_spoken) ||
    !areArraysEqual(initial.consultation_types, current.consultation_types) ||
    Boolean(pendingCertificateFile) ||
    Boolean(removePendingCertificate)
  );
}

export function isCaretakerDirtyCheck(
  initial?: CaretakerProfileData | null,
  current?: CaretakerProfileData
): boolean {
  if (!initial || !current) return false;
  return (
    (initial.relationship_to_patient || '') !== (current.relationship_to_patient || '') ||
    (initial.crisis_phone_number || '') !== (current.crisis_phone_number || '')
  );
}
