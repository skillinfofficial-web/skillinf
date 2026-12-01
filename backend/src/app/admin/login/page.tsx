'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Leaf, Mail, Lock, AlertCircle } from 'lucide-react';
import styles from './login.module.css';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const emailNorm = email.trim().toLowerCase();
      const res  = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNorm, password }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.role === 'sub') {
          sessionStorage.setItem('admin_permissions', JSON.stringify(data.permissions ?? []));
          sessionStorage.setItem('admin_label',       data.label ?? '');
          sessionStorage.setItem('admin_email',       data.email ?? emailNorm);
        } else {
          sessionStorage.removeItem('admin_permissions');
          sessionStorage.setItem('admin_label', 'Master Admin');
          sessionStorage.setItem('admin_email', data.email ?? emailNorm);
        }
        router.push('/admin');
        return;
      }
      setError(data.message || 'Invalid email or password. Please try again.');
    } catch {
      setError('Unable to reach authentication service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        {/* Logo */}
        <div className={styles.logoRow}>
          <div className={styles.logoIcon}>
            <Leaf size={24} />
          </div>
          <div>
            <p className={styles.logoName}>SKILLINF</p>
            <p className={styles.logoSub}>Admin Portal</p>
          </div>
        </div>

        <h1 className={styles.title}>Welcome back</h1>
        <p className={styles.subtitle}>Sign in to access the admin panel</p>

        {error && (
          <div className={styles.errorBox}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="admin-email">Email Address</label>
            <div className={styles.inputWrap}>
              <Mail size={16} className={styles.inputIcon} />
              <input
                id="admin-email"
                type="email"
                className={styles.input}
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                autoFocus
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="admin-password">Password</label>
            <div className={styles.inputWrap}>
              <Lock size={16} className={styles.inputIcon} />
              <input
                id="admin-password"
                type="password"
                className={styles.input}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          </div>

          <button
            id="admin-login-btn"
            type="submit"
            className={styles.submitBtn}
            disabled={loading}
          >
            {loading ? 'Signing in…' : 'Sign In to Admin Panel'}
          </button>
        </form>

        <p className={styles.footer}>
          SkillInf Admin Panel &copy; {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
