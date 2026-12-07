export type SleepQuality = 'good' | 'fair' | 'poor';

interface SleepInputFields {
  startedAt: string;
  endedAt: string;
  timeZone: string;
  quality?: SleepQuality;
  note?: string;
}

export interface CreateSleepRecordInput extends SleepInputFields {
  clientRequestId: string;
}
type EditableSleepFields = Omit<SleepInputFields, 'quality' | 'note'> & { quality?: SleepQuality | null; note?: string | null };
export type PatchSleepRecordInput = {
  [Key in keyof EditableSleepFields]-?: Required<Pick<EditableSleepFields, Key>> & Partial<EditableSleepFields>;
}[keyof EditableSleepFields];

export interface RemoteSleepRecord extends SleepInputFields {
  id: string;
  localDate: string;
  durationMinutes: number;
  createdAt: string;
  updatedAt: string;
}
export interface SleepSummary {
  totalSleepMinutes: number;
  totalSleepHours: number;
  recordsCount: number;
}
export interface SleepDailyResponse {
  localDate: string;
  records: RemoteSleepRecord[];
  summary: SleepSummary;
}
export interface SleepWeeklyResponse {
  days: (SleepSummary & { localDate: string })[];
}

export interface SleepRecord {
  id: string;
  date: string;
  bedtime: string; // "23:15"
  wakeTime: string; // "06:45"
  durationMinutes: number; // 450 (7.5h)
  deepSleepMinutes: number; // 120 (2h)
  lightSleepMinutes: number; // 240 (4h)
  remMinutes: number; // 90 (1.5h)
  quality: SleepQuality;
  notes?: string;
}

export interface DaySleepItem {
  dayName: string;
  date: string;
  hours: number;
  quality: SleepQuality;
  isToday?: boolean;
}

export interface DailySleep {
  date: string;
  bedtime: string;
  wakeTime: string;
  durationMinutes: number;
  targetHours: number;
  quality: SleepQuality;
  records: SleepRecord[];
  weeklySleep: DaySleepItem[];
}

