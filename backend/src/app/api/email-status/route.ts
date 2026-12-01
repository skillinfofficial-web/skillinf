import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { evaluateStudentLive, toISTMidnight, type ReminderCategory } from '@/lib/dueEval';
import { requireAdmin } from '@/lib/adminAuth';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const RESEND_DAILY_QUOTA  = 100;
const RESEND_MONTHLY_QUOTA = 3000;

interface CategoryStats {
  needed: number;
  sent: number;
  failed: number;
}

interface RecipientLog {
  email: string;
  name: string;
  domain: string;
  step: number;
  nextStep?: number;
  category: ReminderCategory;
  status: 'sent' | 'failed';
  error?: string;
  sentAtIST: string;
}

interface DailyReminderSummary {
  istDate: string;
  istToday: string;
  lastRunAtIST: string;
  runCount: number;
  totalNeeded: number;
  sentCount: number;
  failedCount: number;
  skippedNotStarted: number;
  skippedPastEndDate: number;
  byCategory: Record<ReminderCategory, CategoryStats>;
  recipients: RecipientLog[];
}

function emptyCategoryMap(): Record<ReminderCategory, CategoryStats> {
  return {
    due_tomorrow:     { needed: 0, sent: 0, failed: 0 },
    due_today:        { needed: 0, sent: 0, failed: 0 },
    overdue_next_due: { needed: 0, sent: 0, failed: 0 },
    overdue:          { needed: 0, sent: 0, failed: 0 },
  };
}

// GET /api/email-status — backend admin version of email stats + daily 8:00 AM reminder logs
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'email-status' });
  if ('error' in auth) return auth.error;

  try {
    const db  = await getDatabase();
    const now = new Date();

    const istDateStr  = new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
    const istMonthStr = istDateStr.slice(0, 7);

    const [
      totalAll,
      totalToday,
      totalMonth,
      byType,
      rawRuns,
      verifiedUsers,
      courses,
    ] = await Promise.all([
      db.collection('email_logs').countDocuments({}),
      db.collection('email_logs').countDocuments({ istDate: istDateStr }),
      db.collection('email_logs').countDocuments({ istMonth: istMonthStr }),
      db.collection('email_logs').aggregate([
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).toArray(),
      db.collection('due_reminder_runs')
        .find({})
        .sort({ runAt: -1 })
        .limit(90)
        .toArray(),
      db.collection('users').find({
        linkedinVerified: true,
        $or: [
          { 'steps.step1': { $ne: true } },
          { 'steps.step2': { $ne: true } },
          { 'steps.step3': { $ne: true } },
          { 'steps.step4': { $ne: true } },
        ],
      }, {
        projection: {
          name: 1, email: 1, domain: 1, startDate: 1, endDate: 1,
          registeredAt: 1, createdAt: 1, steps: 1, submissions: 1,
          lastDueReminderDateIST: 1, lastOverdueReminderDateIST: 1,
          duedateReminderStep1: 1, duedateReminderStep2: 1, duedateReminderStep3: 1, duedateReminderStep4: 1,
          dueTodayReminderStep1: 1, dueTodayReminderStep2: 1, dueTodayReminderStep3: 1, dueTodayReminderStep4: 1,
        },
      }).toArray(),
      db.collection('CompanyInternships').find({}, { projection: { name: 1, weeks: 1 } }).toArray(),
    ]);

    // Check Resend API key status
    let resendStatus = 'unknown';
    try {
      const r = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      });
      resendStatus = r.ok ? 'active' : 'error';
    } catch {
      resendStatus = 'error';
    }

    // ── Live pending evaluation for today (IST) ───────────────────────────────
    const nowIST = toISTMidnight(now);
    const courseMap = new Map(
      courses.map(c => [c.name as string, c.weeks as { week: number; deadlineDays: number }[]])
    );
    const liveCounts: Record<ReminderCategory, number> = {
      due_tomorrow: 0,
      due_today: 0,
      overdue_next_due: 0,
      overdue: 0,
    };
    let liveTotalNeeded = 0;
    let liveSkippedNotStarted = 0;
    let liveSkippedPastEndDate = 0;
    const livePendingList: {
      email: string;
      name: string;
      domain: string;
      step: number;
      nextStep?: number;
      category: ReminderCategory;
    }[] = [];

    for (const u of verifiedUsers) {
      const weeks = courseMap.get(u.domain as string);
      if (!weeks || weeks.length < 4) continue;
      const res = evaluateStudentLive(u as Record<string, unknown>, weeks, nowIST);
      if (res.action === 'skip_not_started') {
        liveSkippedNotStarted++;
        continue;
      }
      if (res.action === 'skip_past_end_date') {
        liveSkippedPastEndDate++;
        continue;
      }
      if (res.action !== 'none' && res.step) {
        liveCounts[res.action]++;
        liveTotalNeeded++;
        livePendingList.push({
          email: u.email as string,
          name: u.name as string,
          domain: u.domain as string,
          step: res.step,
          ...(res.nextStep ? { nextStep: res.nextStep } : {}),
          category: res.action,
        });
      }
    }

    // ── Group cron execution logs by IST date (newest first, max 30 days) ────
    const byDateMap = new Map<string, DailyReminderSummary>();
    for (const run of rawRuns) {
      const key = (run.istDate as string) || '';
      if (!key) continue;

      let entry = byDateMap.get(key);
      if (!entry) {
        entry = {
          istDate: key,
          istToday: (run.istToday as string) || key,
          lastRunAtIST: (run.runAtIST as string) || '',
          runCount: 0,
          totalNeeded: 0,
          sentCount: 0,
          failedCount: 0,
          skippedNotStarted: (run.skippedNotStarted as number) || 0,
          skippedPastEndDate: (run.skippedPastEndDate as number) || 0,
          byCategory: emptyCategoryMap(),
          recipients: [],
        };
        byDateMap.set(key, entry);
      }

      entry.runCount += 1;
      entry.totalNeeded += (run.totalNeeded as number) || 0;
      entry.sentCount   += (run.sentCount as number) || 0;
      entry.failedCount += (run.failedCount as number) || 0;

      const runCats = (run.byCategory ?? {}) as Partial<Record<ReminderCategory, CategoryStats>>;
      (['due_tomorrow', 'due_today', 'overdue_next_due', 'overdue'] as ReminderCategory[]).forEach(cat => {
        const src = runCats[cat];
        if (src) {
          entry!.byCategory[cat].needed += src.needed || 0;
          entry!.byCategory[cat].sent   += src.sent || 0;
          entry!.byCategory[cat].failed += src.failed || 0;
        }
      });

      const recs = (run.recipients ?? []) as RecipientLog[];
      entry.recipients.push(...recs);
    }

    const dailyRuns = Array.from(byDateMap.values())
      .sort((a, b) => b.istDate.localeCompare(a.istDate))
      .slice(0, 30);

    return NextResponse.json({
      success: true,
      resendStatus,
      totalAll,
      totalToday,
      totalMonth,
      byType: byType.map(b => ({ type: b._id as string, count: b.count as number })),
      quota: {
        daily:   { used: totalToday,  limit: RESEND_DAILY_QUOTA,   remaining: Math.max(0, RESEND_DAILY_QUOTA  - totalToday) },
        monthly: { used: totalMonth,  limit: RESEND_MONTHLY_QUOTA, remaining: Math.max(0, RESEND_MONTHLY_QUOTA - totalMonth) },
      },
      istDate:  istDateStr,
      istMonth: istMonthStr,
      livePending: {
        totalNeeded: liveTotalNeeded,
        skippedNotStarted: liveSkippedNotStarted,
        skippedPastEndDate: liveSkippedPastEndDate,
        byCategory: liveCounts,
        students: livePendingList,
      },
      dailyRuns,
    });
  } catch (err) {
    console.error('[GET /api/email-status]', err);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
