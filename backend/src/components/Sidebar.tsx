'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NotificationBell from './NotificationBell';
import {
  LayoutDashboard,
  PlusCircle,
  BookOpen,
  Layers,
  FolderKanban,
  Building2,
  FileText,
  GraduationCap,
  Link2,
  Settings,
  User,
  LogOut,
  Menu,
  X,
  Leaf,
  Package,
  CreditCard,
  Tag,
  Megaphone,
  Gift,
  CalendarDays,
  Monitor,
  Mail,
  Ticket,
  Briefcase,
  Award,
} from 'lucide-react';
import styles from './Sidebar.module.css';

const navSections = [
  {
    title: 'MAIN',
    items: [
      { key: 'dashboard', name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
      { key: 'add-content', name: 'Add Content', path: '/admin/add', icon: PlusCircle },
    ],
  },
  {
    title: 'CONTENT',
    items: [
      { key: 'internships',         name: 'Internships',          path: '/admin/internships',          icon: BookOpen },
      { key: 'programs',            name: 'Programs',             path: '/admin/programs',             icon: Layers },
      { key: 'projects',            name: 'Projects',             path: '/admin/projects',             icon: FolderKanban },
      { key: 'company-internships', name: 'Company Internships',  path: '/admin/company-internships',  icon: Building2 },
      { key: 'domains',             name: 'Domains',              path: '/admin/domains',              icon: Tag },
      { key: 'batches',             name: 'Batches',              path: '/admin/batches',              icon: CalendarDays },
      { key: 'platforms',           name: 'Platforms',            path: '/admin/platforms',            icon: Monitor },
      { key: 'announcement',        name: 'Announcement Bar',     path: '/admin/announcement',         icon: Megaphone },
      { key: 'careers',             name: 'Careers',              path: '/admin/careers',              icon: Briefcase },
      { key: 'event-certificates',  name: 'Event Certificates',   path: '/admin/event-certificates',   icon: Award },
      { key: 'offer-codes',         name: 'Offer Codes',          path: '/admin/offer-codes',          icon: Ticket },
    ],
  },
  {
    title: 'MANAGEMENT',
    items: [
      { key: 'applications',    name: 'Applications',          path: '/admin/applications',          icon: FileText },
      { key: 'e-certificate',   name: 'E-Certificate',         path: '/admin/e-certificate',         icon: GraduationCap },
      { key: 'linkedin-verify', name: 'Verification',          path: '/admin/linkedin-verify',       icon: Link2 },
      { key: 'physical-certs',  name: 'Physical Certificates', path: '/admin/physical-certificates', icon: Package },
      { key: 'payments',        name: 'Payments',              path: '/admin/payments',              icon: CreditCard },
      { key: 'referrals',       name: 'Referrals',             path: '/admin/referrals',             icon: Gift },
      { key: 'email-status',    name: 'Email Status',          path: '/admin/email-status',          icon: Mail },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { key: 'settings', name: 'Settings', path: '/admin/settings', icon: Settings },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [role, setRole] = useState<'master' | 'sub'>('master');
  const [allowedKeys, setAllowedKeys] = useState<Set<string> | null>(null);

  useEffect(() => {
    fetch('/api/admin/auth')
      .then(r => r.json())
      .then(d => {
        if (d?.success && d.role === 'sub' && Array.isArray(d.permissions)) {
          setRole('sub');
          const keys = new Set<string>(
            d.permissions
              .filter((p: { key: string; view?: boolean; edit?: boolean }) => p.view || p.edit)
              .map((p: { key: string }) => p.key)
          );
          setAllowedKeys(keys);
        } else {
          setRole('master');
          setAllowedKeys(null);
        }
      })
      .catch(() => { /* keep default until verified by server */ });
  }, []);

  const isActive = (path: string) => {
    if (path === '/admin') return pathname === '/admin';
    return pathname.startsWith(path);
  };

  return (
    <>
      {/* ─── Mobile top bar ─────────────────────────── */}
      <header className={styles.mobileHeader}>
        <button
          className={styles.menuBtn}
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={22} />
        </button>
        <span className={styles.mobileLogo}>SKILLINF ADMIN</span>
        <div className={styles.mobileProfile}>
          <NotificationBell />
        </div>
      </header>

      {/* ─── Mobile overlay ─────────────────────────── */}
      {mobileOpen && (
        <div
          className={styles.overlay}
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ─── Sidebar ────────────────────────────────── */}
      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}>
        {/* Logo */}
        <div className={styles.logoRow}>
          <div className={styles.logoIcon}>
            <Leaf size={20} />
          </div>
          <div className={styles.logoText}>
            <span className={styles.logoName}>SKILLINF</span>
            <span className={styles.logoSub}>ADMIN</span>
          </div>
          <div className={styles.logoActions}>
            <NotificationBell />
            <button
              className={styles.closeBtn}
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className={styles.nav}>
          {navSections.map((section) => {
            const visibleItems = role === 'sub' && allowedKeys
              ? section.items.filter(item => allowedKeys.has(item.key))
              : section.items;
            if (visibleItems.length === 0) return null;
            return (
              <div key={section.title} className={styles.section}>
                <span className={styles.sectionTitle}>{section.title}</span>
                <ul className={styles.navList}>
                  {visibleItems.map((item) => {
                    const active = isActive(item.path);
                    const Icon = item.icon;
                    return (
                      <li key={item.path}>
                        <Link
                          href={item.path}
                          className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
                          onClick={() => setMobileOpen(false)}
                        >
                          {active && <span className={styles.activeBar} />}
                          <span className={styles.navIcon}><Icon size={18} /></span>
                          <span className={styles.navLabel}>{item.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={styles.sidebarFooter}>
          <div className={styles.footerDivider} />
          <Link href="/admin/profile" className={styles.footerLink} onClick={() => setMobileOpen(false)}>
            <User size={16} />
            <span>Admin Profile</span>
          </Link>
          <button
            className={styles.footerLink}
            onClick={async () => {
              try { await fetch('/api/admin/auth', { method: 'DELETE' }); } catch { /* ignore */ }
              sessionStorage.removeItem('admin_permissions');
              sessionStorage.removeItem('admin_label');
              sessionStorage.removeItem('admin_email');
              window.location.href = '/admin/login';
            }}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
