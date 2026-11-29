'use client';

import { useState, useEffect, useMemo } from 'react';
import styles from './EmailStatus.module.css';

type ReminderCategory = 'due_tomorrow' | 'due_today' | 'overdue_next_due' | 'overdue';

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
  skippedNotStarted?: number;
  skippedPastEndDate: number;
  byCategory: Record<ReminderCategory, CategoryStats>;
  recipients: RecipientLog[];
}

interface LivePendingStudent {
  email: string;
  name: string;
  domain: string;
  step: number;
  nextStep?: number;
  category: ReminderCategory;
}

interface EmailStats {
  totalAll: number;
  totalToday: number;
  totalMonth: number;
  byType: { type: string; count: number }[];
  resendStatus?: string;
  quota: {
    daily:   { used: number; limit: number; remaining: number };
    monthly: { used: number; limit: number; remaining: number };
  };
  istDate: string;
  istMonth: string;
  livePending?: {
    totalNeeded: number;
    skippedNotStarted?: number;
    skippedPastEndDate: number;
    byCategory: Record<ReminderCategory, number>;
    students: LivePendingStudent[];
  };
  dailyRuns?: DailyReminderSummary[];
}

const CATEGORY_META: Record<ReminderCategory, { label: string; short: string; color: string; bg: string }> = {
  due_tomorrow:     { label: '1 Day Before Due',       short: '1 Day Before',      color: '#b45309', bg: '#fffbeb' },
  due_today:        { label: 'Due Today',              short: 'Due Today',         color: '#c2410c', bg: '#fff7ed' },
  overdue_next_due: { label: 'Crossed + Next Week Due', short: 'Crossed + Next Due', color: '#991b1b', bg: '#fef2f2' },
  overdue:          { label: 'Exceeded Due (Overdue)', short: 'Overdue',           color: '#dc2626', bg: '#fef2f2' },
};

const ALL_CATEGORIES: ReminderCategory[] = ['due_tomorrow', 'due_today', 'overdue_next_due', 'overdue'];

export default function EmailStatusPage() {
  const [stats,   setStats]   = useState<EmailStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  // Daily reminder history UI state
  const [selectedDate,   setSelectedDate]   = useState<string>('');
  const [catFilter,      setCatFilter]      = useState<ReminderCategory | 'all'>('all');
  const [statusFilter,   setStatusFilter]   = useState<'all' | 'sent' | 'failed'>('all');
  const [showLiveQueue,  setShowLiveQueue]  = useState(false);

  const fetchStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res  = await fetch('/api/email-status');
      const data = await res.json();
      if (data.success) {
        setStats(data);
        const runs = (data.dailyRuns ?? []) as DailyReminderSummary[];
        if (runs.length > 0 && (!selectedDate || !runs.some(r => r.istDate === selectedDate))) {
          setSelectedDate(runs[0].istDate);
        }
      } else {
        setError(data.message ?? 'Failed to load.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRun = useMemo(() => {
    const runs = stats?.dailyRuns ?? [];
    if (runs.length === 0) return null;
    return runs.find(r => r.istDate === selectedDate) ?? runs[0];
  }, [stats, selectedDate]);

  const filteredRecipients = useMemo(() => {
    if (!selectedRun) return [];
    return selectedRun.recipients.filter(r => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [selectedRun, catFilter, statusFilter]);

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Email Status</h1>
          <p className={styles.sub}>
            Resend email quota &amp; daily 8:00 AM IST reminder tracking &nbsp;·&nbsp; IST date: {stats?.istDate ?? '—'}
            {stats?.resendStatus && (
              <span className={stats.resendStatus === 'active' ? styles.badgeActive : styles.badgeError}>
                Resend API {stats.resendStatus === 'active' ? '✓ Active' : '✗ Error'}
              </span>
            )}
          </p>
        </div>
        <button className={styles.refreshBtn} onClick={fetchStats} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {loading && (
        <div className={styles.loadingWrap}>
          <div className={styles.spinner} />
          <p>Loading email stats…</p>
        </div>
      )}

      {error && !loading && (
        <div className={styles.errorBox}>⚠ {error}</div>
      )}

      {stats && !loading && (() => {
        const { quota, totalAll, totalToday, totalMonth, byType, livePending, dailyRuns = [] } = stats;
        const dailyPct     = Math.min(100, Math.round((quota.daily.used   / quota.daily.limit)   * 100));
        const monthlyPct   = Math.min(100, Math.round((quota.monthly.used / quota.monthly.limit) * 100));
        const dailyColor   = dailyPct   >= 90 ? '#ef4444' : dailyPct   >= 70 ? '#f59e0b' : '#10b981';
        const monthlyColor = monthlyPct >= 90 ? '#ef4444' : monthlyPct >= 70 ? '#f59e0b' : '#10b981';

        return (
          <>
            {/* Zero state info */}
            {totalAll === 0 && dailyRuns.length === 0 && (
              <div className={styles.infoBox}>
                ℹ️ <strong>Email tracking started.</strong> No emails have been logged yet.
                Counts update automatically after the first email is sent
                (project approval, due-date reminder, etc).
              </div>
            )}

            {/* Quota cards */}
            <div className={styles.cards}>
              <div className={styles.card}>
                <p className={styles.cardLabel}>📅 Daily Quota (IST)</p>
                <p className={styles.cardBig} style={{ color: dailyColor }}>
                  {quota.daily.remaining}
                  <span className={styles.cardUnit}> remaining</span>
                </p>
                <div className={styles.bar}>
                  <div className={styles.barFill}
                    style={{ width: `${Math.max(dailyPct, 2)}%`, background: dailyColor }} />
                </div>
                <p className={styles.cardMeta}>
                  {quota.daily.used} sent &nbsp;/&nbsp; {quota.daily.limit} daily limit
                </p>
              </div>

              <div className={styles.card}>
                <p className={styles.cardLabel}>📆 Monthly Quota · {stats.istMonth}</p>
                <p className={styles.cardBig} style={{ color: monthlyColor }}>
                  {quota.monthly.remaining}
                  <span className={styles.cardUnit}> remaining</span>
                </p>
                <div className={styles.bar}>
                  <div className={styles.barFill}
                    style={{ width: `${Math.max(monthlyPct, 2)}%`, background: monthlyColor }} />
                </div>
                <p className={styles.cardMeta}>
                  {quota.monthly.used} sent &nbsp;/&nbsp; {quota.monthly.limit} monthly limit
                </p>
              </div>

              <div className={styles.card}>
                <p className={styles.cardLabel}>📊 Total Emails Sent</p>
                <p className={styles.cardBig} style={{ color: '#6366f1' }}>
                  {totalAll}
                  <span className={styles.cardUnit}> all time</span>
                </p>
                <div className={styles.subStats}>
                  <div>
                    <p className={styles.cardMeta}>Today (IST)</p>
                    <p className={styles.cardSubBig}>{totalToday}</p>
                  </div>
                  <div>
                    <p className={styles.cardMeta}>This Month</p>
                    <p className={styles.cardSubBig}>{totalMonth}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Pending Queue for Today (8:00 AM IST Reminder Categories) */}
            {livePending && (
              <div className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                  <div>
                    <h2 className={styles.breakdownTitle} style={{ margin: 0 }}>
                      ⏰ Pending Reminders Needed Today ({stats.istDate})
                    </h2>
                    <p className={styles.sectionSub}>
                      Students currently eligible for today&apos;s reminder (LinkedIn verified &amp; within internship end date)
                    </p>
                  </div>
                  <div className={styles.liveRight}>
                    <span className={styles.liveTotalBadge}>
                      {livePending.totalNeeded} needed
                    </span>
                    {livePending.students.length > 0 && (
                      <button
                        type="button"
                        className={styles.toggleBtn}
                        onClick={() => setShowLiveQueue(v => !v)}
                      >
                        {showLiveQueue ? 'Hide list' : 'View list'}
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.catGrid}>
                  {ALL_CATEGORIES.map(cat => {
                    const meta = CATEGORY_META[cat];
                    const count = livePending.byCategory[cat] ?? 0;
                    return (
                      <div key={cat} className={styles.catMiniCard} style={{ borderColor: `${meta.color}33`, background: meta.bg }}>
                        <span className={styles.catMiniLabel} style={{ color: meta.color }}>{meta.label}</span>
                        <span className={styles.catMiniVal} style={{ color: meta.color }}>{count}</span>
                      </div>
                    );
                  })}
                </div>

                {((livePending.skippedNotStarted ?? 0) > 0 || livePending.skippedPastEndDate > 0) && (
                  <p className={styles.skippedNote}>
                    {(livePending.skippedNotStarted ?? 0) > 0 && `Skipped ${livePending.skippedNotStarted} student(s) whose internship start date has not arrived yet. `}
                    {livePending.skippedPastEndDate > 0 && `Skipped ${livePending.skippedPastEndDate} student(s) whose internship end date has already passed.`}
                  </p>
                )}

                {showLiveQueue && livePending.students.length > 0 && (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Student Email</th>
                          <th>Name</th>
                          <th>Domain</th>
                          <th>Week</th>
                          <th>Category</th>
                        </tr>
                      </thead>
                      <tbody>
                        {livePending.students.map((s, idx) => {
                          const meta = CATEGORY_META[s.category];
                          return (
                            <tr key={`${s.email}-${idx}`}>
                              <td className={styles.emailNeutral}>{s.email}</td>
                              <td>{s.name}</td>
                              <td>{s.domain}</td>
                              <td>{s.nextStep ? `Week ${s.step} → ${s.nextStep}` : `Week ${s.step}`}</td>
                              <td>
                                <span className={styles.catBadge} style={{ color: meta.color, background: meta.bg }}>
                                  {meta.short}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Daily 8:00 AM Auto-Reminder Records */}
            <div className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <div>
                  <h2 className={styles.breakdownTitle} style={{ margin: 0 }}>
                    📬 Daily Auto-Reminder Sending Records (8:00 AM IST)
                  </h2>
                  <p className={styles.sectionSub}>
                    Per-date summary &amp; delivery status (<span className={styles.textGreen}>green = sent</span>, <span className={styles.textRed}>red = failed</span>)
                  </p>
                </div>

                {dailyRuns.length > 0 && (
                  <select
                    className={styles.dateSelect}
                    value={selectedRun?.istDate ?? ''}
                    onChange={e => setSelectedDate(e.target.value)}
                    aria-label="Select reminder run date"
                  >
                    {dailyRuns.map(run => (
                      <option key={run.istDate} value={run.istDate}>
                        {run.istDate} — {run.sentCount} sent / {run.failedCount} failed ({run.totalNeeded} needed)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {dailyRuns.length === 0 ? (
                <p className={styles.emptyText}>
                  No 8:00 AM IST cron runs logged yet — daily sending records will appear here automatically after the next cron run.
                </p>
              ) : selectedRun && (
                <>
                  {/* Date pills (quick switcher for recent days) */}
                  <div className={styles.datePills}>
                    {dailyRuns.slice(0, 10).map(run => (
                      <button
                        key={run.istDate}
                        type="button"
                        onClick={() => setSelectedDate(run.istDate)}
                        className={`${styles.datePill} ${selectedRun.istDate === run.istDate ? styles.datePillActive : ''}`}
                      >
                        <span>{run.istDate}</span>
                        {run.failedCount > 0 && <span className={styles.pillFailDot}>{run.failedCount}</span>}
                      </button>
                    ))}
                  </div>

                  {/* Totals bar for selected date */}
                  <div className={styles.runSummaryRow}>
                    <div className={styles.runStat}>
                      <span className={styles.runStatLabel}>Needed</span>
                      <span className={styles.runStatNum}>{selectedRun.totalNeeded}</span>
                    </div>
                    <div className={styles.runStat}>
                      <span className={styles.runStatLabel}>Sent</span>
                      <span className={`${styles.runStatNum} ${styles.textGreen}`}>{selectedRun.sentCount}</span>
                    </div>
                    <div className={styles.runStat}>
                      <span className={styles.runStatLabel}>Failed</span>
                      <span className={`${styles.runStatNum} ${selectedRun.failedCount > 0 ? styles.textRed : ''}`}>
                        {selectedRun.failedCount}
                      </span>
                    </div>
                    <div className={styles.runStat}>
                      <span className={styles.runStatLabel}>Skipped (Not Started)</span>
                      <span className={styles.runStatNum}>{selectedRun.skippedNotStarted ?? 0}</span>
                    </div>
                    <div className={styles.runStat}>
                      <span className={styles.runStatLabel}>Skipped (End Date)</span>
                      <span className={styles.runStatNum}>{selectedRun.skippedPastEndDate}</span>
                    </div>
                    <div className={styles.runStatMeta}>
                      Last run: <strong>{selectedRun.lastRunAtIST || selectedRun.istToday}</strong>
                      {selectedRun.runCount > 1 && ` (${selectedRun.runCount} runs)`}
                    </div>
                  </div>

                  {/* Category breakdown for selected date */}
                  <div className={styles.catGrid}>
                    {ALL_CATEGORIES.map(cat => {
                      const meta = CATEGORY_META[cat];
                      const st = selectedRun.byCategory[cat] ?? { needed: 0, sent: 0, failed: 0 };
                      return (
                        <div key={cat} className={styles.catDetailCard}>
                          <span className={styles.catDetailTitle} style={{ color: meta.color }}>{meta.label}</span>
                          <div className={styles.catDetailNums}>
                            <span>Needed: <strong>{st.needed}</strong></span>
                            <span className={styles.textGreen}>Sent: <strong>{st.sent}</strong></span>
                            <span className={st.failed > 0 ? styles.textRed : ''}>Failed: <strong>{st.failed}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Filters */}
                  <div className={styles.filterBar}>
                    <div className={styles.filterGroup}>
                      <button
                        type="button"
                        className={`${styles.filterBtn} ${catFilter === 'all' ? styles.filterBtnActive : ''}`}
                        onClick={() => setCatFilter('all')}
                      >
                        All Categories ({selectedRun.recipients.length})
                      </button>
                      {ALL_CATEGORIES.map(cat => (
                        <button
                          key={cat}
                          type="button"
                          className={`${styles.filterBtn} ${catFilter === cat ? styles.filterBtnActive : ''}`}
                          onClick={() => setCatFilter(cat)}
                        >
                          {CATEGORY_META[cat].short} ({selectedRun.byCategory[cat]?.needed ?? 0})
                        </button>
                      ))}
                    </div>

                    <div className={styles.filterGroup}>
                      {(['all', 'sent', 'failed'] as const).map(st => (
                        <button
                          key={st}
                          type="button"
                          className={`${styles.filterBtn} ${statusFilter === st ? styles.filterBtnActive : ''}`}
                          onClick={() => setStatusFilter(st)}
                        >
                          {st === 'all' ? 'All Status' : st === 'sent' ? `✓ Sent (${selectedRun.sentCount})` : `✗ Failed (${selectedRun.failedCount})`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Recipients table */}
                  {filteredRecipients.length === 0 ? (
                    <p className={styles.emptyText}>
                      No recipients matched for this date / filter.
                    </p>
                  ) : (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Status</th>
                            <th>Student Email</th>
                            <th>Name</th>
                            <th>Domain</th>
                            <th>Week</th>
                            <th>Category</th>
                            <th>Time (IST)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRecipients.map((r, idx) => {
                            const meta = CATEGORY_META[r.category] ?? CATEGORY_META.due_tomorrow;
                            const isFailed = r.status === 'failed';
                            return (
                              <tr key={`${r.email}-${r.step}-${idx}`} className={isFailed ? styles.rowFailed : styles.rowSent}>
                                <td>
                                  <span className={isFailed ? styles.statusBadgeFail : styles.statusBadgeSent}>
                                    {isFailed ? '✗ Failed' : '✓ Sent'}
                                  </span>
                                </td>
                                <td>
                                  <span className={isFailed ? styles.emailRed : styles.emailGreen}>
                                    {r.email}
                                  </span>
                                  {isFailed && r.error && (
                                    <div className={styles.errDetail}>{r.error}</div>
                                  )}
                                </td>
                                <td>{r.name}</td>
                                <td>{r.domain}</td>
                                <td>{r.nextStep ? `Week ${r.step} → ${r.nextStep}` : `Week ${r.step}`}</td>
                                <td>
                                  <span className={styles.catBadge} style={{ color: meta.color, background: meta.bg }}>
                                    {meta.short}
                                  </span>
                                </td>
                                <td className={styles.timeCell}>{r.sentAtIST}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Type breakdown */}
            <div className={styles.breakdownSection}>
              <h2 className={styles.breakdownTitle}>Breakdown by Email Type</h2>
              {byType.length === 0 ? (
                <p className={styles.emptyText}>
                  No emails tracked yet — will appear here once emails start sending.
                </p>
              ) : (
                <div className={styles.breakdownList}>
                  {byType.map(t => (
                    <div key={t.type} className={styles.breakdownRow}>
                      <span className={styles.typeLabel}>{t.type.replace(/_/g, ' ')}</span>
                      <div className={styles.typeBar}>
                        <div
                          className={styles.typeBarFill}
                          style={{ width: `${Math.round((t.count / totalAll) * 100)}%` }}
                        />
                      </div>
                      <span className={styles.typeCount}>{t.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        );
      })()}
    </div>
  );
}
