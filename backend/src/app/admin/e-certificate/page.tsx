'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Award, Loader2, AlertCircle, Users, Search, RefreshCw } from 'lucide-react';
import styles from './ECertificate.module.css';

interface ECertUser {
  id: string;
  name: string;
  email: string;
  mobileNumber?: string;
  domain: string;
  startDate: string | null;
  endDate: string | null;
  eCertPaid: boolean;
  certificateUnlocked: boolean;
  orderId: string | null;
  paidAt: string | null;
  createdAt: string | null;
}

function isEndDateReached(endDate: string | null): boolean {
  if (!endDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  return !isNaN(end.getTime()) && today >= end;
}

export default function ECertificatePage() {
  const [records, setRecords] = useState<ECertUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = () => {
    setLoading(true); setError('');
    fetch('/api/e-certificate', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { if (d.success) setRecords(d.users); else setError(d.message || 'Failed.'); })
      .catch(() => setError('Network error. Please try again.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(u =>
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.domain.toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q)
    );
  }, [records, search]);

  const fmtDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }) : '—';

  const fmtShortDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
    }) : '—';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>E-Certificate</h1>
          <p className={styles.description}>
            Interns who have completed their e-certificate payment and unlocked their digital certificate.
          </p>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.countPill}>
            <Award size={14} />
            {loading ? '…' : records.length} Issued
          </div>
          <button type="button" className={styles.refreshBtn} onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? styles.spinner : ''} />
            Refresh
          </button>
        </div>
      </header>

      {!loading && !error && records.length > 0 && (
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search by student name, email, domain, or Certificate ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      )}

      {loading && (
        <div className={styles.stateBox}>
          <Loader2 size={26} className={styles.spinner} />
          <p>Loading records…</p>
        </div>
      )}
      {error && !loading && (
        <div className={`${styles.stateBox} ${styles.errorBox}`}>
          <AlertCircle size={22} />
          <p>{error}</p>
        </div>
      )}
      {!loading && !error && records.length === 0 && (
        <div className={styles.stateBox}>
          <Users size={40} className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>No e-certificates issued yet</p>
          <p className={styles.emptyHint}>Once interns pay and unlock their certificate, they&apos;ll appear here.</p>
        </div>
      )}

      {!loading && !error && records.length > 0 && filtered.length === 0 && (
        <div className={styles.stateBox}>
          <p className={styles.emptyTitle}>No matching E-Certificate records</p>
          <p className={styles.emptyHint}>Try clearing your search filter.</p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Student</th>
                <th>Domain</th>
                <th>Certificate ID</th>
                <th>E-Certificate</th>
                <th>End Date</th>
                <th>Paid / Issued</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u, i) => {
                const downloadable = isEndDateReached(u.endDate);
                return (
                  <tr key={u.id} className={styles.row}>
                    <td className={styles.srNo}>{i + 1}</td>
                    <td className={styles.studentCell}>
                      <p className={styles.studentName}>{u.name}</p>
                      <p className={styles.studentEmail}>{u.email}</p>
                    </td>
                    <td>
                      <span className={styles.domainBadge}>{u.domain}</span>
                    </td>
                    <td className={styles.certIdCell}>{u.id}</td>
                    <td>
                      <span className={styles.certBadge}>
                        <svg viewBox="0 0 12 10" fill="none" className={styles.certTick}>
                          <path d="M1 5l3 4 7-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {downloadable ? 'Download Unlocked' : 'Paid (Awaiting End Date)'}
                      </span>
                    </td>
                    <td className={styles.dateCell}>{fmtShortDate(u.endDate)}</td>
                    <td className={styles.dateCell}>{fmtDate(u.paidAt ?? u.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
