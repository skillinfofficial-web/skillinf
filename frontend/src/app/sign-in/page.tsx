'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import styles from './SignIn.module.css';

interface DomainOption { id: string; domain: string; }

export default function SignInPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error,   setError]   = useState('');
  const [noAcct,  setNoAcct]  = useState(false);
  const [loading, setLoading] = useState(false);

  // Multi-domain state
  const [domainOptions, setDomainOptions]   = useState<DomainOption[]>([]);
  const [selectingDomain, setSelectingDomain] = useState(false);
  const [selectedDomainId, setSelectedDomainId] = useState('');

  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setNoAcct(false);
    setLoading(true);
    try {
      const res  = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const text = await res.text();
      let data: {
        success?: boolean;
        message?: string;
        requireDomainSelect?: boolean;
        domains?: DomainOption[];
        hasJoinedWhatsapp?: boolean;
      } = {};
      try { data = JSON.parse(text); } catch {
        setError('Server timed out or returned an unexpected response. Please try again.');
        setLoading(false);
        return;
      }

      // Multiple domains — show picker
      if (data.requireDomainSelect && data.domains) {
        setDomainOptions(data.domains);
        setSelectingDomain(true);
        setLoading(false);
        return;
      }

      if (!data.success) {
        setError(data.message || 'Sign in failed.');
        if (res.status === 401 && data.message?.includes('No account')) setNoAcct(true);
        setLoading(false);
        return;
      }
      // First-time login → show WhatsApp join gate
      router.push(data.hasJoinedWhatsapp ? '/dashboard' : '/join-whatsapp');
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  const submitDomainPick = async () => {
    if (!selectedDomainId) { setError('Please select a domain.'); return; }
    setLoading(true); setError('');
    try {
      const res  = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, domainId: selectedDomainId }),
      });
      const text = await res.text();
      let data: { success?: boolean; message?: string; hasJoinedWhatsapp?: boolean } = {};
      try { data = JSON.parse(text); } catch {
        setError('Server timed out or returned an unexpected response. Please try again.');
        setLoading(false);
        return;
      }
      if (!data.success) { setError(data.message || 'Sign in failed.'); setLoading(false); return; }
      router.push(data.hasJoinedWhatsapp ? '/dashboard' : '/join-whatsapp');
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      {/* Brand bar */}
      <div className={styles.brand}>
        <Link href="/" className={styles.logoWrap} aria-label="Skillinf Home">
          <Image
            src="/skillinf-logo.webp"
            alt="Skillinf — Learn Built Grow"
            width={160}
            height={60}
            priority
            className={styles.logoImg}
          />
        </Link>
      </div>

      <main className={styles.main}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', maxWidth: '480px' }}>
        <div className={styles.card}>
          <div className={styles.cardHead}>
            <h1 className={styles.title}>
              {selectingDomain ? 'Choose Your Domain' : 'Welcome back'}
            </h1>
            <h2 className={styles.sub}>
              {selectingDomain
                ? 'You have multiple internship enrollments. Select which domain to continue with.'
                : 'Sign in to continue your internship journey'}
            </h2>
          </div>

          {/* ── Domain picker step ── */}
          {selectingDomain ? (
            <div className={styles.domainPicker}>
              {error && <div className={styles.errorBox}>{error}</div>}
              <div className={styles.domainList}>
                {domainOptions.map(opt => (
                  <button
                    key={opt.id}
                    className={`${styles.domainOption} ${selectedDomainId === opt.id ? styles.domainOptionActive : ''}`}
                    onClick={() => setSelectedDomainId(opt.id)}
                    type="button"
                  >
                    <span className={styles.domainRadio}>
                      {selectedDomainId === opt.id ? '●' : '○'}
                    </span>
                    <span className={styles.domainName}>{opt.domain}</span>
                    {selectedDomainId === opt.id && (
                      <span className={styles.domainCheck}>✓</span>
                    )}
                  </button>
                ))}
              </div>
              <button
                className={styles.submitBtn}
                disabled={!selectedDomainId || loading}
                onClick={submitDomainPick}
                type="button"
              >
                {loading ? 'Signing in…' : 'Continue to Dashboard →'}
              </button>
              <button
                className={styles.backBtn}
                onClick={() => { setSelectingDomain(false); setSelectedDomainId(''); setError(''); }}
                type="button"
              >
                ← Back
              </button>
            </div>
          ) : (
            /* ── Regular login form ── */
            <form onSubmit={submit} className={styles.form} noValidate>
              {error && (
                <div className={styles.errorBox}>
                  {error}
                  {noAcct && (
                    <span> <Link href="/sign-up" className={styles.errLink}>Create an account</Link></span>
                  )}
                </div>
              )}

              <div className={styles.field}>
                <label className={styles.label} htmlFor="si-email">Email ID</label>
                <input id="si-email" className={styles.input} type="email" placeholder="arun@example.com"
                  value={form.email} onChange={update('email')} required autoComplete="email" />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="si-password">
                  Password <span className={styles.hint}>(sent in your verification email)</span>
                </label>
                <input id="si-password" className={styles.input} type="password" placeholder="••••••••••"
                  value={form.password} onChange={update('password')} required autoComplete="current-password" />
              </div>

              <button id="si-submit" className={styles.submitBtn} type="submit" disabled={loading}>
                {loading ? 'Signing in…' : 'Sign In'}
              </button>
            </form>
          )}

          <p className={styles.footer}>
            Don&apos;t have an account yet?{' '}
            <Link href="/sign-up" className={styles.link}>Create one</Link>
          </p>
        </div>

        {/* SEO: benefits section for crawlers */}
        <section style={{ marginTop: '32px', padding: '24px 28px', width: '100%', background: '#fff', border: '1px solid #e4ebe7', borderRadius: '16px', boxShadow: '0 2px 12px rgba(0,122,99,0.05)' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '10px', color: '#0f172a' }}>
            Your Skillinf Internship Dashboard
          </h2>
          <p style={{ color: '#66736d', lineHeight: 1.75, marginBottom: '10px', fontSize: '0.875rem' }}>
            Sign in to access your personalized internship dashboard. Track your 30-day program progress, download your verifiable certificate, view project tasks, and manage your profile.
          </p>
          <p style={{ color: '#66736d', lineHeight: 1.75, fontSize: '0.875rem' }}>
            New to Skillinf? <Link href="/sign-up" style={{ color: '#00b894', fontWeight: 700 }}>Create a free account today</Link> and enroll in a virtual internship — AI, Web Development, Data Science, Python, Cybersecurity, or UI/UX Design.
          </p>
        </section>
        </div>

      </main>
    </div>
  );
}
