'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import styles from './maintenance.module.css';

export default function MaintenanceClient({ message }: { message: string }) {
  const [dots, setDots] = useState('');

  useEffect(() => {
    const iv = setInterval(() => setDots(d => d.length >= 3 ? '' : d + '.'), 600);
    return () => clearInterval(iv);
  }, []);

  const lines = message.split('\n').filter(Boolean);
  const supportEmail = lines
    .flatMap(l => l.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [])
    .find(Boolean);

  return (
    <div className={styles.page}>
      {/* Fixed top brand bar — same as sign-in / sign-up */}
      <div className={styles.brand}>
        <Image
          src="/skillinf-logo.webp"
          alt="Skillinf — Learn Built Grow"
          width={160}
          height={48}
          priority
          className={styles.logoImg}
        />
      </div>

      {/* Centre card */}
      <div className={styles.card}>

        {/* Animated gear icon */}
        <div className={styles.iconWrap}>
          <div className={styles.iconBg}>
            <svg
              className={styles.gearIcon}
              width="48"
              height="48"
              viewBox="0 0 56 56"
              fill="none"
            >
              <path
                d="M28 18a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM28 22a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"
                fill="currentColor"
              />
              <path
                d="M24.5 6l-.8 3.2a14 14 0 0 0-3.8 2.2L16.5 10l-5 8.7 2.5 2.1A14.1 14.1 0 0 0 14 24a14 14 0 0 0 .2 2.2l-2.7 2 5 8.7 3.4-1.4a14 14 0 0 0 3.8 2.2L24.5 41h10l.8-3.3a14 14 0 0 0 3.8-2.2l3.4 1.4 5-8.7-2.7-2A14 14 0 0 0 45 24a14 14 0 0 0-.2-2.2l2.5-2.1-5-8.7-3.4 1.4a14 14 0 0 0-3.8-2.2L34.5 7h-10z"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
              />
            </svg>
          </div>
        </div>

        <h1 className={styles.title}>Under Maintenance</h1>
        <p className={styles.subtitle}>We&rsquo;ll be back soon{dots}</p>

        <div className={styles.divider} />

        <div className={styles.messageBox}>
          {lines.map((line, i) => (
            <p key={i} className={styles.messageLine}>
              {line}
            </p>
          ))}
        </div>

        {supportEmail && (
          <a href={`mailto:${supportEmail}`} className={styles.emailBtn}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="M2 7l10 7 10-7" />
            </svg>
            Contact Support
          </a>
        )}

        <p className={styles.footer}>
          &copy; {new Date().getFullYear()} Skillinf &mdash; All rights reserved
        </p>
      </div>
    </div>
  );
}
