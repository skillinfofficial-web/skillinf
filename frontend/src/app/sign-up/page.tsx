'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import styles from './SignUp.module.css';

// Fallback domains shown while loading or if API fails
const FALLBACK_DOMAINS = [
  'AI & Machine Learning',
  'Data Science',
  'Web Development',
  'Full Stack Development',
  'Python Development',
  'Data Analytics',
  'Cloud Computing',
  'Cybersecurity',
  'UI/UX Design',
  'Automation',
];

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function SignUpPage() {
  const router = useRouter();
  const [isChangeDomain, setIsChangeDomain] = useState(false);

  // Resume resubmission mode (?resubmit=<userId>)
  const [resubmitId,         setResubmitId]         = useState<string | null>(null);
  const [previousResumeLink, setPreviousResumeLink] = useState<string>('');
  const [prefillLoading,     setPrefillLoading]     = useState(false);
  const [prefillFatalError,  setPrefillFatalError]  = useState('');

  const [form, setForm] = useState({
    name: '', email: '', mobileNumber: '', domain: '',
    startDate: '', referralCode: '', collegeUniversity: '', resumeLink: '',
  });
  const [error,         setError]         = useState('');
  const [loading,       setLoading]       = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  // 4-second confirmation popup state
  const [popupOpen,      setPopupOpen]      = useState(false);
  const [popupIsResubmit, setPopupIsResubmit] = useState(false);
  const [countdown,      setCountdown]      = useState(4);
  const redirectTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownTimerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  // Dynamic domains state
  const [domains,        setDomains]        = useState<string[]>(FALLBACK_DOMAINS);
  const [domainsLoading, setDomainsLoading] = useState(true);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current)  clearTimeout(redirectTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Read ?addDomain=1, ?ref=, and ?resubmit= from URL without useSearchParams
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('addDomain') === '1') setIsChangeDomain(true);
    const refParam = params.get('ref');
    if (refParam) setForm(prev => ({ ...prev, referralCode: refParam }));

    const resubmitParam = params.get('resubmit')?.trim();
    if (resubmitParam) {
      setResubmitId(resubmitParam);
      setPrefillLoading(true);
      setTermsAccepted(true);
      fetch(`/api/auth/resume-resubmit?id=${encodeURIComponent(resubmitParam)}`, { cache: 'no-store' })
        .then(r => r.json())
        .then(d => {
          if (!d.success) {
            setPrefillFatalError(d.message || 'Invalid or expired resubmission link.');
            return;
          }
          const u = d.user;
          setForm({
            name:              u.name ?? '',
            collegeUniversity: u.collegeUniversity ?? '',
            email:             u.email ?? '',
            mobileNumber:      u.mobileNumber ?? '',
            domain:            u.domain ?? '',
            startDate:         u.startDate ?? '',
            referralCode:      u.referralCode ?? '',
            resumeLink:        '',
          });
          setPreviousResumeLink(u.resumeLink ?? '');
        })
        .catch(() => setPrefillFatalError('Failed to load your details. Please try again.'))
        .finally(() => setPrefillLoading(false));
    }
  }, []);

  // Fetch domains dynamically from admin-managed list
  useEffect(() => {
    fetch('/api/domains')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.domains && d.domains.length > 0) {
          const names = d.domains.map((x: { name: string } | string) =>
            typeof x === 'string' ? x : x.name
          );
          setDomains(names);
        }
      })
      .catch(() => {
        // Silently keep fallback domains on network error
      })
      .finally(() => setDomainsLoading(false));
  }, []);

  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  /** Returns yyyy-mm-dd for a date that is `days` after the given date string */
  const addDays = (dateStr: string, days: number) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  };

  const computedEndDate = addDays(form.startDate, 30);

  const startFourSecondRedirect = (targetUrl: string, isResubmit: boolean) => {
    setPopupIsResubmit(isResubmit);
    setCountdown(4);
    setPopupOpen(true);

    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    if (redirectTimerRef.current)  clearTimeout(redirectTimerRef.current);

    countdownTimerRef.current = setInterval(() => {
      setCountdown(prev => (prev > 1 ? prev - 1 : 1));
    }, 1000);

    redirectTimerRef.current = setTimeout(() => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      router.push(targetUrl);
    }, 4000);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim())              { setError('Full Name is required.'); return; }
    if (!form.collegeUniversity.trim()) { setError('College / University name is required.'); return; }
    if (!form.email.trim())             { setError('Email ID is required.'); return; }
    if (!/^\d{10}$/.test(form.mobileNumber.trim())) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!form.domain)                   { setError('Please select a course domain.'); return; }
    if (!form.resumeLink.trim())        { setError('Resume Drive link is required.'); return; }
    if (!isValidHttpUrl(form.resumeLink)) { setError('Please enter a valid Resume Drive link starting with https://.'); return; }
    if (!form.startDate)                { setError('Start Date is required.'); return; }
    if (!termsAccepted) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = resubmitId ? '/api/auth/resume-resubmit' : '/api/auth/register';
      const payload  = resubmitId ? { ...form, userId: resubmitId } : form;

      const res  = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) { setError(data.message || 'Submission failed.'); return; }

      const uidParam = encodeURIComponent(data.waToken || data.userId || resubmitId || '');
      const nextUrl = resubmitId && data.hasJoinedWhatsapp
        ? '/'
        : `/join-whatsapp?from=signup&uid=${uidParam}`;

      startFourSecondRedirect(nextUrl, !!resubmitId);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isResubmitMode = Boolean(resubmitId);

  return (
    <div className={styles.page}>
      {/* ── 4-Second Submission Confirmation Popup ── */}
      {popupOpen && (
        <div className={styles.popupOverlay} role="dialog" aria-modal="true" aria-labelledby="signup-popup-title">
          <div className={styles.popupCard}>
            <div className={styles.popupIconWrap}>✓</div>
            <h2 id="signup-popup-title" className={styles.popupTitle}>
              {popupIsResubmit ? 'Resume Link Resubmitted!' : 'Submission Completed!'}
            </h2>
            <p className={styles.popupText}>
              Now your submission is done. The <strong>Skillinf verification team</strong> will verify your resume and send an email to you regarding your selection for this internship process. Thank you!
            </p>
            <div className={styles.popupTimerBar}>
              <div className={styles.popupTimerFill} />
            </div>
            <p className={styles.popupCountdown}>
              Redirecting in {countdown}s…
            </p>
          </div>
        </div>
      )}

      {/* ── Brand bar ── */}
      <div className={styles.brand}>
        <Link href="/" className={styles.logoWrap} aria-label="Skillinf Home">
          <Image
            src="/skillinf-logo.webp"
            alt="Skillinf"
            width={140}
            height={50}
            priority
            className={styles.logoImg}
          />
        </Link>
      </div>

      {/* ── Card ── */}
      <main className={styles.main}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', maxWidth: '520px' }}>
        <div className={styles.card}>
          <div className={styles.cardHead}>
            <h1 className={styles.title}>
              {isResubmitMode
                ? 'Resubmit Your Resume Link'
                : isChangeDomain
                  ? 'Add Another Domain'
                  : 'Create your Skillinf account'}
            </h1>
            <h2 className={styles.sub}>
              {isResubmitMode
                ? 'Update your Resume Drive link with public view permission and resubmit below'
                : isChangeDomain
                  ? 'Enroll in a new internship domain using your existing email and mobile number'
                  : 'Join thousands of students building real skills'}
            </h2>
          </div>

          {!isResubmitMode && (
            <div className={styles.multiDomainBanner}>
              <span className={styles.mdbIcon}>*</span>
              <div>
                <p className={styles.mdbTitle}>Multiple Domain Internships Supported!</p>
                <p className={styles.mdbText}>
                  One person can do multiple domain internships with the same email ID.
                  Each domain gets a separate dashboard and certificate.
                </p>
              </div>
            </div>
          )}

          {isResubmitMode && !prefillLoading && !prefillFatalError && (
            <div className={styles.resubmitBanner}>
              <div>
                <p className={styles.resubmitBannerTitle}>Resume Link Action Required</p>
                <p style={{ margin: 0 }}>
                  Your application details are prefilled below. Please paste a working Google Drive resume link with <strong>Anyone with the link (Viewer)</strong> permission in the highlighted box and click Resubmit.
                </p>
              </div>
            </div>
          )}

          {prefillLoading ? (
            <div className={styles.successBox}>
              <p>Loading your application details…</p>
            </div>
          ) : prefillFatalError ? (
            <div className={styles.errorBox}>
              {prefillFatalError}{' '}
              <Link href="/sign-in" className={styles.link}>Go to Sign In</Link>
            </div>
          ) : (
            <form onSubmit={submit} className={styles.form} noValidate>
              {error && <div className={styles.errorBox}>{error}</div>}

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-name">
                  Full Name <span className={styles.req}>*</span>
                </label>
                <input id="su-name" className={styles.input} type="text" placeholder="Arun Kumar"
                  value={form.name} onChange={update('name')} required autoComplete="name" />
                <p className={styles.fieldNote}>Note: This name will be printed on your certificate. Please enter your correct full name.</p>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-college">
                  College / University <span className={styles.req}>*</span>
                </label>
                <input id="su-college" className={styles.input} type="text"
                  placeholder="e.g. Anna University"
                  value={form.collegeUniversity} onChange={update('collegeUniversity')}
                  required autoComplete="organization" />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-email">
                  Email ID <span className={styles.req}>*</span>
                </label>
                <input id="su-email" className={styles.input} type="email" placeholder="arun@example.com"
                  value={form.email} onChange={update('email')} required autoComplete="email" />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-mobile">
                  Mobile Number <span className={styles.req}>*</span>
                </label>
                <input id="su-mobile" className={styles.input} type="tel" placeholder="10-digit number"
                  value={form.mobileNumber} onChange={update('mobileNumber')} required
                  maxLength={10} autoComplete="tel" />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-domain">
                  Course Domain <span className={styles.req}>*</span>
                </label>
                <select id="su-domain" className={styles.select} value={form.domain}
                  onChange={update('domain')} required disabled={domainsLoading}>
                  <option value="">
                    {domainsLoading ? 'Loading domains…' : '— Select your domain —'}
                  </option>
                  {domains.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              {/* ── Resume Drive Link (below Course Domain) ── */}
              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-resume">
                  Resume Drive Link <span className={styles.req}>*</span>
                </label>
                <input
                  id="su-resume"
                  className={`${styles.input} ${isResubmitMode ? styles.inputHighlightRed : ''}`}
                  type="url"
                  placeholder="https://drive.google.com/file/d/..."
                  value={form.resumeLink}
                  onChange={update('resumeLink')}
                  required
                  autoFocus={isResubmitMode}
                  autoComplete="url"
                />
                {isResubmitMode ? (
                  <p className={styles.resubmitFieldNote}>
                    Please check that this Google Drive link has public view permission (&ldquo;Anyone with the link can view&rdquo;) before submitting.
                    {previousResumeLink && (
                      <span className={styles.resubmitPrevLink}>Previous link: {previousResumeLink}</span>
                    )}
                  </p>
                ) : (
                  <p className={styles.fieldNote}>
                    Note: Before uploading the link, please check once that the link has public view permission (Anyone with the link can view).
                  </p>
                )}
              </div>

              <div className={styles.dateRow}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="su-start">
                    Start Date <span className={styles.req}>*</span>
                  </label>
                  <input id="su-start" className={styles.input} type="date"
                    value={form.startDate} onChange={update('startDate')}
                    required />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="su-end">
                    End Date <span className={styles.hint}>(auto · 30-day internship)</span>
                  </label>
                  <input id="su-end" className={`${styles.input} ${styles.inputReadonly}`} type="date"
                    value={computedEndDate} readOnly tabIndex={-1} />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="su-referral">
                  Referral Code <span className={styles.hint}>(optional)</span>
                </label>
                <input id="su-referral" className={styles.input} type="text"
                  placeholder="e.g. SKLAB1234"
                  value={form.referralCode}
                  onChange={update('referralCode')}
                  maxLength={12}
                  autoComplete="off" />
              </div>

              {/* ── Terms & Conditions checkbox ── */}
              <div className={styles.termsRow}>
                <input
                  id="terms-checkbox"
                  type="checkbox"
                  className={styles.termsCheckbox}
                  checked={termsAccepted}
                  onChange={e => { setTermsAccepted(e.target.checked); setError(''); }}
                />
                <label htmlFor="terms-checkbox" className={styles.termsLabel}>
                  I agree to the{' '}
                  <Link href="/terms" className={styles.consentLink} target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</Link>
                  {' '}and{' '}
                  <Link href="/privacy-policy" className={styles.consentLink} target="_blank" rel="noopener noreferrer">Privacy Policy</Link>
                  {' '}of Skillinf.
                </label>
              </div>

              <button id="su-submit" className={styles.submitBtn} type="submit" disabled={loading || !termsAccepted}>
                {loading
                  ? (isResubmitMode ? 'Resubmitting…' : 'Submitting…')
                  : isResubmitMode
                    ? 'Resubmit Resume & Application'
                    : isChangeDomain
                      ? 'Enroll in New Domain'
                      : 'Create Account'}
              </button>
            </form>
          )}

          <p className={styles.footer}>
            Already have an account?{' '}
            <Link href="/sign-in" className={styles.link}>Sign in</Link>
          </p>
        </div>

        {/* SEO: benefits section for crawlers */}
        <section style={{ marginTop: '28px', padding: '24px 28px', width: '100%', background: '#fff', border: '1px solid #e4ebe7', borderRadius: '16px', boxShadow: '0 2px 12px rgba(0,122,99,0.05)' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '10px', color: '#0f172a' }}>
            Why Join Skillinf Today?
          </h2>
          <p style={{ color: '#66736d', lineHeight: 1.75, marginBottom: '10px', fontSize: '0.875rem' }}>
            Create your free Skillinf account today and start your virtual internship journey. We offer structured 30-day programs across AI &amp; ML, Data Science, Web Development, Full Stack, Python, Cloud Computing, Cybersecurity, UI/UX Design, and Automation.
          </p>
          <p style={{ color: '#66736d', lineHeight: 1.75, marginBottom: '10px', fontSize: '0.875rem' }}>
            Once enrolled, access your dashboard, guided project tasks, and earn a verifiable digital certificate you can share on LinkedIn and with employers.
          </p>
          <p style={{ color: '#66736d', lineHeight: 1.75, fontSize: '0.875rem' }}>
            Open to students, freshers, and working professionals across India. No prior experience required &mdash; sign up today and take the first step toward a stronger career profile.
          </p>
        </section>
        </div>

      </main>
    </div>
  );
}
