const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type ReminderCategory = 'due_tomorrow' | 'due_today' | 'overdue_next_due' | 'overdue';

export function toISTMidnight(d: Date): Date {
  const istDate = new Date(d.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate()));
}

function addCalendarDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function parseISODateMidnight(value: unknown): Date | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
    const [y, m, d] = value.trim().slice(0, 10).split('-').map(Number);
    if (y && m && d) return new Date(Date.UTC(y, m - 1, d));
  }
  return null;
}

function resolveUserStartIST(user: Record<string, unknown>): Date {
  const fromStart = parseISODateMidnight(user.startDate);
  if (fromStart) return fromStart;
  const rawReg = user.registeredAt ?? user.createdAt ?? new Date();
  const parsed = new Date(rawReg as string | Date);
  return toISTMidnight(isNaN(parsed.getTime()) ? new Date() : parsed);
}

function resolveUserEndIST(user: Record<string, unknown>): Date | null {
  const fromEnd = parseISODateMidnight(user.endDate);
  if (fromEnd) return fromEnd;
  if (user.endDate instanceof Date && !isNaN(user.endDate.getTime())) {
    return toISTMidnight(user.endDate);
  }
  return null;
}

export interface LiveEvalResult {
  action: ReminderCategory | 'skip_not_started' | 'skip_past_end_date' | 'none';
  step?: number;
  nextStep?: number;
}

/**
 * Evaluate which due-reminder category (if any) a student still needs today (IST).
 * Mirrors frontend/src/lib/dueReminder.ts evaluateStudentDueReminder.
 */
export function evaluateStudentLive(
  user: Record<string, unknown>,
  weeks: { week: number; deadlineDays: number }[],
  nowIST: Date,
): LiveEvalResult {
  const startIST = resolveUserStartIST(user);
  if (nowIST < startIST) {
    return { action: 'skip_not_started' };
  }

  const endIST = resolveUserEndIST(user);
  if (endIST && nowIST > endIST) {
    return { action: 'skip_past_end_date' };
  }

  const todayKey = nowIST.toISOString().slice(0, 10);
  if (user.lastDueReminderDateIST === todayKey) {
    return { action: 'none' };
  }

  let cumulativeDays = 0;
  const dueDates = weeks.map(w => {
    cumulativeDays += w.deadlineDays;
    return addCalendarDays(startIST, cumulativeDays);
  });

  const steps = (user.steps ?? {}) as Record<string, boolean | undefined>;
  const submissions = (user.submissions ?? {}) as Record<string, string | null | undefined>;

  let pendingIdx = -1;
  for (let i = 0; i < 4; i++) {
    const k = `step${i + 1}`;
    if (!steps[k] && !submissions[k]) {
      pendingIdx = i;
      break;
    }
  }
  if (pendingIdx === -1) return { action: 'none' };

  const pendingStep = pendingIdx + 1;
  const pendingDue = dueDates[pendingIdx];
  const tomorrowIST = addCalendarDays(nowIST, 1);

  if (pendingDue.getTime() === tomorrowIST.getTime()) {
    return user[`duedateReminderStep${pendingStep}`]
      ? { action: 'none' }
      : { action: 'due_tomorrow', step: pendingStep };
  }

  if (pendingDue.getTime() === nowIST.getTime()) {
    return user[`dueTodayReminderStep${pendingStep}`]
      ? { action: 'none' }
      : { action: 'due_today', step: pendingStep };
  }

  if (nowIST > pendingDue) {
    for (let j = pendingIdx + 1; j < 4; j++) {
      const nextStep = j + 1;
      const nextDue = dueDates[j];
      const isTomorrow = nextDue.getTime() === tomorrowIST.getTime();
      const isToday = nextDue.getTime() === nowIST.getTime();
      if (isTomorrow || isToday) {
        const flagKey = isToday
          ? `overdueOnNextStep${pendingStep}_to_${nextStep}`
          : `overdueBeforeNextStep${pendingStep}_to_${nextStep}`;
        if (!user[flagKey]) {
          return { action: 'overdue_next_due', step: pendingStep, nextStep };
        }
      }
    }

    const lastOverdueKey = user.lastOverdueReminderDateIST as string | undefined;
    if (lastOverdueKey) {
      const lastOverdueDate = parseISODateMidnight(lastOverdueKey);
      const twoDaysAgo = addCalendarDays(nowIST, -2);
      if (lastOverdueDate && lastOverdueDate > twoDaysAgo) {
        return { action: 'none' };
      }
    }
    return { action: 'overdue', step: pendingStep };
  }

  return { action: 'none' };
}
