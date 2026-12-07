import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import * as service from '@/services/sleep.service';
import type { CreateSleepRecordInput, PatchSleepRecordInput, SleepDailyResponse, SleepWeeklyResponse } from '@/types/sleep';
import { nutritionLocalDate } from '@/utils/nutritionDisplay';

type Request<T> = { owner: string; date: string } & (
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; message: string }
);

export function useSleepJournal(accountId: string | null) {
  const today = nutritionLocalDate();
  const session = useRef<{ owner: string; date: string; daily: number; weekly: number } | null>(null);
  const [daily, setDaily] = useState<Request<SleepDailyResponse> | null>(null);
  const [weekly, setWeekly] = useState<Request<SleepWeeklyResponse> | null>(null);
  const load = useCallback(async <T,>(period: 'daily' | 'weekly', date: string,
    fetch: (date: string) => Promise<T>, write: (state: Request<T>) => void) => {
    const current = session.current;
    if (!current) return;
    if (period === 'daily') current.date = date;
    const id = ++current[period];
    const scope = { owner: current.owner, date };
    const isCurrent = () => session.current === current && current[period] === id;
    write({ ...scope, status: 'loading' });
    try {
      const data = await fetch(date);
      if (isCurrent()) write({ ...scope, status: 'success', data });
    } catch (error) {
      if (isCurrent()) write({ ...scope, status: 'error', message: error instanceof ApiError && error.status === 401
        ? 'Phiên đăng nhập không hợp lệ.' : 'Không thể tải nhật ký giấc ngủ. Vui lòng thử lại.' });
    }
  }, []);
  const loadDailySleep = useCallback((date = nutritionLocalDate()) =>
    load('daily', date, service.getDailySleep, setDaily), [load]);
  const loadWeeklySleep = useCallback((date = nutritionLocalDate()) =>
    load('weekly', date, service.getWeeklySleep, setWeekly), [load]);

  useLayoutEffect(() => {
    if (!accountId) return;
    session.current = { owner: accountId, date: today, daily: 0, weekly: 0 };
    void loadDailySleep(today);
    void loadWeeklySleep(today);
    return () => { session.current = null; };
  }, [accountId, today, loadDailySleep, loadWeeklySleep]);

  const mutate = async <T,>(action: (isCurrent: () => boolean) => Promise<T>): Promise<T | null> => {
    const current = session.current;
    if (!current || current.owner !== accountId) return null;
    const isCurrent = () => session.current === current;
    try {
      const result = await action(isCurrent);
      if (!isCurrent()) return null;
      await Promise.all([loadDailySleep(current.date), loadWeeklySleep()]);
      return isCurrent() ? result : null;
    } catch (error) {
      if (!isCurrent()) return null;
      throw error;
    }
  };
  const day = daily?.owner === accountId ? daily : null;
  const week = weekly?.owner === accountId && weekly.date === today ? weekly : null;
  const sleepDaily = day?.status === 'success' ? day.data : null;
  const sleepWeekly = week?.status === 'success' ? week.data : null;
  return {
    sleepDaily, sleepWeekly,
    todaySleepSummary: day?.date === today ? sleepDaily?.summary ?? null
      : sleepWeekly?.days.find((entry) => entry.localDate === today) ?? null,
    selectedSleepDate: day?.date ?? today,
    sleepLoading: !!accountId && (!day || day.status === 'loading'),
    sleepError: day?.status === 'error' ? day.message : null,
    sleepWeeklyLoading: !!accountId && (!week || week.status === 'loading'),
    sleepWeeklyError: week?.status === 'error' ? week.message : null,
    todaySleepError: (day?.date === today ? day : week)?.status === 'error',
    loadDailySleep, loadWeeklySleep,
    createSleepRecord: (input: CreateSleepRecordInput) => mutate((current) => service.createSleepRecord(input, current)),
    updateSleepRecord: (id: string, input: PatchSleepRecordInput) => mutate((current) => service.patchSleepRecord(id, input, current)),
    deleteSleepRecord: (id: string) => mutate((current) => service.deleteSleepRecord(id, current)),
  };
}
