export type SelectorOption = { value: string; label: string };

export const COMMON_EPILEPSY_TRIGGERS: string[] = [
  'Sleep Deprivation',
  'Flashing Lights / Photosensitivity',
  'Emotional Stress',
  'Missed Medication',
  'Fever / Physical Illness',
  'Dehydration',
  'Alcohol / Caffeine',
  'Physical Overexertion',
  'Hormonal Fluctuations',
];

export const POPULAR_TIMEZONES: SelectorOption[] = [
  { value: 'Asia/Karachi', label: '🇵🇰 Pakistan Standard Time (PKT, UTC+05:00) — Karachi, Islamabad, Lahore' },
  { value: 'Asia/Dubai', label: '🇦🇪 Gulf Standard Time (GST, UTC+04:00) — Dubai, Abu Dhabi, Muscat' },
  { value: 'Asia/Riyadh', label: '🇸🇦 Saudi Arabia Time (AST, UTC+03:00) — Riyadh, Jeddah, Makkah' },
  { value: 'Asia/Kolkata', label: '🇮🇳 India Standard Time (IST, UTC+05:30) — Mumbai, Delhi, Bengaluru' },
  { value: 'Asia/Dhaka', label: '🇧🇩 Bangladesh Time (BST, UTC+06:00) — Dhaka' },
  { value: 'Asia/Kabul', label: '🇦🇫 Afghanistan Time (AFT, UTC+04:30) — Kabul' },
  { value: 'Europe/London', label: '🇬🇧 UK / Greenwich Mean Time (GMT/BST, UTC+00:00) — London' },
  { value: 'Europe/Berlin', label: '🇩🇪 Central European Time (CET, UTC+01:00) — Berlin, Frankfurt' },
  { value: 'Europe/Paris', label: '🇫🇷 Central European Time (CET, UTC+01:00) — Paris' },
  { value: 'Europe/Istanbul', label: '🇹🇷 Turkey Time (TRT, UTC+03:00) — Istanbul, Ankara' },
  { value: 'America/New_York', label: '🇺🇸 US Eastern Time (ET, UTC-05:00) — New York, Miami, Boston' },
  { value: 'America/Chicago', label: '🇺🇸 US Central Time (CT, UTC-06:00) — Chicago, Dallas, Houston' },
  { value: 'America/Denver', label: '🇺🇸 US Mountain Time (MT, UTC-07:00) — Denver, Phoenix' },
  { value: 'America/Los_Angeles', label: '🇺🇸 US Pacific Time (PT, UTC-08:00) — Los Angeles, San Francisco, Seattle' },
  { value: 'America/Toronto', label: '🇨🇦 Canada Eastern Time (ET, UTC-05:00) — Toronto, Montreal' },
  { value: 'Asia/Singapore', label: '🇸🇬 Singapore Standard Time (SGT, UTC+08:00) — Singapore' },
  { value: 'Asia/Tokyo', label: '🇯🇵 Japan Standard Time (JST, UTC+09:00) — Tokyo' },
  { value: 'Australia/Sydney', label: '🇦🇺 Australian Eastern Time (AEST, UTC+10:00) — Sydney, Melbourne' },
  { value: 'UTC', label: '🌐 Coordinated Universal Time (UTC+00:00)' },
];

export function detectLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi';
  } catch {
    return 'Asia/Karachi';
  }
}

export const DOCTOR_DAY_OPTIONS: SelectorOption[] = [
  { value: 'Monday', label: 'Monday' },
  { value: 'Tuesday', label: 'Tuesday' },
  { value: 'Wednesday', label: 'Wednesday' },
  { value: 'Thursday', label: 'Thursday' },
  { value: 'Friday', label: 'Friday' },
  { value: 'Saturday', label: 'Saturday' },
  { value: 'Sunday', label: 'Sunday' },
];

export const DOCTOR_TIME_OPTIONS: SelectorOption[] = [
  '6:00 AM', '6:30 AM', '7:00 AM', '7:30 AM', '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM',
  '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM',
  '05:00 PM', '05:30 PM', '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM',
  '08:00 PM', '08:30 PM', '09:00 PM', '09:30 PM', '10:00 PM', '10:30 PM',
  '11:00 PM', '11:30 PM', '11:59 PM',
].map((time) => ({ value: time, label: time }));

export const DOCTOR_CONSULTATION_OPTIONS: SelectorOption[] = [
  { value: 'Video', label: 'Video consultation' },
  { value: 'In-person', label: 'In-person consultation' },
  { value: 'Chat', label: 'Chat consultation' },
];
