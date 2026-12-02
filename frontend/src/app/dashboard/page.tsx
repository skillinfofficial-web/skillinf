'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import styles from './Dashboard.module.css';


/* -- Types --------------------------------------------------------------- */
interface QuizWeekStatus {
  passed:        boolean;
  score:         number;
  attempts:      number;
  lastAttemptAt: string;
  passedAt?:     string;
}
interface UserDoc {
  _id: string; internId?: string; name: string; email: string; domain: string;
  mobileNumber?: string;  // stored since Sept 2026; may be absent for older accounts
  startDate: string; endDate: string;
  myReferralCode?: string;
  referredBy?: string | null;
  collegeUniversity?: string | null;
  linkedinVerified: boolean | 'pending'; linkedinPostUrl: string | null;
  steps: { step1: boolean; step2: boolean; step3: boolean; step4: boolean };
  submissions: { step1: string | null; step2: string | null; step3: string | null; step4: string | null };
  certificateUnlocked: boolean;
  paymentDone: boolean;
  physicalCertificate?: {
    paid: boolean;
    address: string;
    mobile: string;
    district: string;
    pincode: string;
    registeredAt?: string;
  } | null;
  // Cross-device quiz status stored in DB
  quizStatus?: { [weekKey: string]: QuizWeekStatus };
}
interface Week { week: number; deadlineDays: number; tutorialUrl: string; embedUrl?: string; keyFeatures: string[]; whatYouLearn: string; projectTitle?: string; projectDescription?: string; projectGuidance?: string; quizQuestions?: { question: string; options: [string,string,string,string]; correctIndex: number; timerSeconds: number }[]; }

/* -- Helpers ------------------------------------------------------------- */
function addDays(dateStr: string, days: number) {
  const d = new Date(dateStr); d.setDate(d.getDate() + days); return d;
}
function fmtDate(d: Date) {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function daysLeft(dueDate: Date) {
  return Math.max(0, Math.round((dueDate.getTime() - Date.now()) / 86400000));
}
function isStepAvailable(user: UserDoc, n: 1 | 2 | 3 | 4): boolean {
  if (user.linkedinVerified !== true) return false;
  if (n === 1) return true;
  return user.steps[`step${n - 1}` as keyof typeof user.steps];
}
function getInitials(name: string) {
  const p = name.trim().split(' ');
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
}
function progressPct(user: UserDoc): number {
  let pts = 0;
  if (user.linkedinVerified === true) pts += 20;
  ['step1', 'step2', 'step3', 'step4'].forEach(k => { if (user.steps[k as keyof typeof user.steps]) pts += 20; });
  return pts;
}

/* -- Offer Letter PDF helper -- */
async function imgToBase64(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('Canvas context unavailable')); return; }
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

async function downloadOfferLetter(user: UserDoc) {
  const { jsPDF } = await import('jspdf');
  const templateB64 = await imgToBase64('/offer-letter-template.webp');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const ML = 20;
  const MR = W - 20;

  // Full-bleed pre-designed offer letter background (header, watermark, seal, MSME, wave)
  doc.addImage(templateB64, 'PNG', 0, 0, W, H, undefined, 'FAST');

  const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const startStr = new Date(user.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const endStr = new Date(user.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

  // Content area starts safely below "Offer Letter" heading (~54.5mm) and ends above bottom seal (~236mm)
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${todayStr}`, MR, 64, { align: 'right' });

  let y = 66;
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('TO,', ML, y);
  y += 6.5;

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(user.name, ML, y);
  y += 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Intern ID: ${user.internId || user._id}`, ML, y);
  y += 12;

  // Subject banner
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  const subjectLines = doc.splitTextToSize(`Subject: Offer Letter for Internship in ${user.domain}`, MR - ML - 12);
  const bannerH = Math.max(11, subjectLines.length * 6 + 5);
  doc.setFillColor(22, 128, 60);
  doc.rect(ML, y - 5, 2, bannerH, 'F');
  doc.setFillColor(240, 253, 244);
  doc.rect(ML + 2.5, y - 5, MR - ML - 2.5, bannerH, 'F');
  doc.setTextColor(21, 101, 52);
  doc.text(subjectLines, ML + 6, y + 1);
  y += bannerH + 7;

  // Salutation
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Dear ${user.name},`, ML, y);
  y += 8;

  // Intro paragraph
  const intro = 'We are delighted to inform you that you have been selected for an internship opportunity with Skillinf. This internship is designed to provide you with practical industry exposure through real-world projects, guided learning, and professional mentorship.';
  const introLines = doc.splitTextToSize(intro, MR - ML);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 48, 60);
  doc.text(introLines, ML, y, { align: 'justify', maxWidth: MR - ML });
  y += introLines.length * 5.6 + 7;

  // Internship summary table
  const tableRows: [string, string][] = [
    ['Internship Role', `Intern - ${user.domain}`],
    ['Commencement Date', startStr],
    ['Completion Date', endStr],
    ['Work Mode', 'Remote / Project-Based'],
  ];
  const valX = ML + 60;
  const rowH = 9;
  tableRows.forEach(([label, value], i) => {
    const ry = y + i * rowH;
    if (i % 2 === 0) {
      doc.setFillColor(243, 251, 246);
      doc.rect(ML, ry - 5.5, MR - ML, rowH, 'F');
    }
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(21, 128, 61);
    doc.text(label, ML + 4, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(value, valX, ry);
  });
  y += tableRows.length * rowH + 9;

  // Closing
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(21, 101, 52);
  doc.text('Welcome to Skillinf, and congratulations!', ML, y);
  y += 6.5;

  const body = 'Your progress and participation will be monitored throughout the internship. Successful completion will be based on your engagement, project performance, and fulfillment of the assigned internship requirements. We are excited to have you begin this learning journey with Skillinf and wish you every success in your professional development.';
  const bodyLines = doc.splitTextToSize(body, MR - ML);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 48, 60);
  doc.text(bodyLines, ML, y, { align: 'justify', maxWidth: MR - ML });

  const safeName = user.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  doc.save(`${safeName}_Skillinf_internship.pdf`);
}

/* -- Certificate PDF generator -------------------------------------------- */
async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load font: ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

interface TextRun {
  text: string;
  color: [number, number, number];
}

function drawJustifiedMixedText(
  doc: import('jspdf').jsPDF,
  segments: TextRun[],
  x: number,
  startY: number,
  maxW: number,
  fontSize: number,
  lineH: number,
) {
  // Split into word units while keeping adjacent spans without spaces (e.g. endStr + '.') attached
  const wordUnits: TextRun[][] = [];
  let currentUnit: TextRun[] = [];
  for (const seg of segments) {
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        if (currentUnit.length > 0) {
          wordUnits.push(currentUnit);
          currentUnit = [];
        }
      } else {
        currentUnit.push({ text: part, color: seg.color });
      }
    }
  }
  if (currentUnit.length > 0) wordUnits.push(currentUnit);

  doc.setFont('Poppins', 'normal');
  doc.setFontSize(fontSize);
  const spaceW = doc.getTextWidth(' ');
  const unitWidth = (unit: TextRun[]) =>
    unit.reduce((sum, run) => sum + doc.getTextWidth(run.text), 0);

  const lines: { units: TextRun[][]; wordsW: number }[] = [];
  let curLine: TextRun[][] = [];
  let curW = 0;
  for (const unit of wordUnits) {
    const uw = unitWidth(unit);
    const nextW = curLine.length === 0 ? uw : curW + spaceW + uw;
    if (curLine.length > 0 && nextW > maxW) {
      lines.push({ units: curLine, wordsW: curW - (curLine.length - 1) * spaceW });
      curLine = [unit];
      curW = uw;
    } else {
      curLine.push(unit);
      curW = nextW;
    }
  }
  if (curLine.length > 0) {
    lines.push({ units: curLine, wordsW: curW - (curLine.length - 1) * spaceW });
  }

  let bodyY = startY;
  lines.forEach((line, idx) => {
    const isLast = idx === lines.length - 1;
    const gap = !isLast && line.units.length > 1
      ? (maxW - line.wordsW) / (line.units.length - 1)
      : spaceW;
    let curX = x;
    for (const unit of line.units) {
      for (const run of unit) {
        doc.setFont('Poppins', 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(run.color[0], run.color[1], run.color[2]);
        doc.text(run.text, curX, bodyY);
        curX += doc.getTextWidth(run.text);
      }
      curX += gap;
    }
    bodyY += lineH;
  });
}

async function downloadCertificate(user: UserDoc) {
  const { jsPDF } = await import('jspdf');
  const QRCode = (await import('qrcode')).default;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297; const H = 210;

  const [templateB64, archivoBoldB64, poppinsRegB64, poppinsSemiBoldB64] = await Promise.all([
    imgToBase64('/certificate-template.webp'),
    fetchFontBase64('/fonts/Archivo-Bold.ttf'),
    fetchFontBase64('/fonts/Poppins-Regular.ttf'),
    fetchFontBase64('/fonts/Poppins-SemiBold.ttf'),
  ]);

  doc.addFileToVFS('Archivo-Bold.ttf', archivoBoldB64);
  doc.addFont('Archivo-Bold.ttf', 'Archivo', 'bold');
  doc.addFileToVFS('Poppins-Regular.ttf', poppinsRegB64);
  doc.addFont('Poppins-Regular.ttf', 'Poppins', 'normal');
  doc.addFileToVFS('Poppins-SemiBold.ttf', poppinsSemiBoldB64);
  doc.addFont('Poppins-SemiBold.ttf', 'Poppins', 'bold');

  const verifyUrl = `https://Skillinf.in/verify-certificate?id=${user._id}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 120, margin: 1,
    color: { dark: '#000000', light: '#ffffff' },
  });

  doc.addImage(templateB64, 'PNG', 0, 0, W, H, undefined, 'FAST');

  const ML = 21.2;
  const maxW = 236.3;

  // Name: Archive/Archivo bold style, #053018, size 48, left-aligned with underline matching name length
  const displayName = user.name.trim().toUpperCase();
  let nameFontSize = 48;
  doc.setFont('Archivo', 'bold');
  doc.setFontSize(nameFontSize);
  let nameWidth = doc.getTextWidth(displayName);
  if (nameWidth > maxW) {
    nameFontSize = Math.max(24, (maxW / nameWidth) * 48);
    doc.setFontSize(nameFontSize);
    nameWidth = doc.getTextWidth(displayName);
  }

  const nameY = 105;
  doc.setTextColor(5, 48, 24); // #053018
  doc.text(displayName, ML, nameY);

  const underlineY = nameY + 2.4;
  doc.setDrawColor(5, 48, 24);
  doc.setLineWidth(1.3);
  doc.line(ML, underlineY, ML + nameWidth, underlineY);

  const startStr = new Date(user.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const endStr = new Date(user.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

  const black: [number, number, number] = [0, 0, 0];
  const greenHighlight: [number, number, number] = [3, 94, 8]; // #035e08

  drawJustifiedMixedText(
    doc,
    [
      { text: 'has successfully completed the ', color: black },
      { text: user.domain, color: greenHighlight },
      { text: ' Internship at SkillInf from ', color: black },
      { text: startStr, color: greenHighlight },
      { text: ' to ', color: black },
      { text: endStr, color: greenHighlight },
      {
        text: '. During the internship, the candidate successfully completed all assigned tasks, activities, and projects, demonstrating commitment and dedication throughout the program.',
        color: black,
      },
    ],
    ML,
    123,
    maxW,
    14,
    7.0,
  );

  // QR at existing bottom-left coordinates; Certificate ID beneath so it never overlaps the bottom seal
  const qrX = 18; const qrY = 165; const qrSize = 22;
  doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

  doc.setFont('Poppins', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(60, 60, 60);
  doc.text('Certificate ID:', qrX, qrY + qrSize + 3.5);
  doc.setFont('Poppins', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(5, 48, 24);
  doc.text(user._id, qrX, qrY + qrSize + 6.8);

  const safeName = user.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  doc.save(`${safeName}_Skillinf_certificate.pdf`);
}


/* ======================================================================
   GUIDANCE LOCK LINK — shows locked red link until quiz passed
====================================================================== */
function GuidanceLockLink({ domain, week }: { domain: string; week: number }) {
  const [showNote, setShowNote] = useState(false);
  useEffect(() => {
    if (!showNote) return;
    const t = setTimeout(() => setShowNote(false), 5000);
    return () => clearTimeout(t);
  }, [showNote]);
  return (
    <div className={styles.guidanceLockWrap}>
      <button
        className={styles.guidanceLinkLocked}
        onClick={() => setShowNote(true)}
        type="button"
      >
        Project Guidance Details &rarr; View
      </button>
      {showNote && (
        <p className={styles.guidanceLockNote}>
          Complete the week quiz successfully to access project guidance.
        </p>
      )}
    </div>
  );
}

/* ======================================================================
   SUBMIT LOCK LINK — shows locked Submit Project button until quiz passed
====================================================================== */
function SubmitLockLink({ week }: { week: number }) {
  const [showNote, setShowNote] = useState(false);
  useEffect(() => {
    if (!showNote) return;
    const t = setTimeout(() => setShowNote(false), 5000);
    return () => clearTimeout(t);
  }, [showNote]);
  return (
    <div className={styles.guidanceLockWrap}>
      <button
        className={styles.submitBtnQuizLocked}
        onClick={() => setShowNote(true)}
        type="button"
      >
        Submit Project
      </button>
      {showNote && (
        <p className={styles.guidanceLockNote}>
          Complete the Week {week} quiz successfully to unlock project submission.
        </p>
      )}
    </div>
  );
}

/* ======================================================================
   MAIN COMPONENT
====================================================================== */
export default function DashboardPage() {  const router = useRouter();
  const [user, setUser] = useState<UserDoc | null>(null);
  const [otherInternships, setOtherInternships] = useState<{id: string, domain: string}[]>([]);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [loading, setLoading] = useState(true);
  const [noData, setNoData] = useState(false);
  const [liUrl, setLiUrl] = useState('');
  const [liMsg, setLiMsg] = useState('');
  const [liLoad, setLiLoad] = useState(false);
  const [stepLinks, setStepLinks] = useState(['', '', '', '']);
  const [stepMsgs, setStepMsgs] = useState(['', '', '', '']);
  const [stepLoads, setStepLoads] = useState([false, false, false, false]);

  // Project submit modal
  const [projectModal, setProjectModal] = useState<{ open: boolean; weekIdx: number } | null>(null);
  const [projectDriveLink, setProjectDriveLink] = useState('');
  const [projectSubmitMsg, setProjectSubmitMsg] = useState('');
  const [projectSubmitting, setProjectSubmitting] = useState(false);

  const openProjectModal = (weekIdx: number) => {
    setProjectModal({ open: true, weekIdx });
    setProjectDriveLink('');
    setProjectSubmitMsg('');
  };
  const closeProjectModal = () => { setProjectModal(null); setProjectDriveLink(''); setProjectSubmitMsg(''); };

  // Payment prices + discounts
  const [eCertPrice,           setECertPrice]           = useState(149);
  const [eCertDiscount,        setECertDiscount]        = useState(0);
  const [physicalCertPrice,    setPhysicalCertPrice]    = useState(149);
  const [physicalCertDiscount, setPhysicalCertDiscount] = useState(0);

  // E-cert payment modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payLoad, setPayLoad] = useState(false);
  const [payMsg, setPayMsg] = useState('');

  // Physical cert modal
  const [showPhysicalModal, setShowPhysicalModal] = useState(false);
  const [physicalForm, setPhysicalForm] = useState({ address: '', mobile: '', district: '', pincode: '' });
  const [physicalPayLoad, setPhysicalPayLoad] = useState(false);
  const [physicalPayMsg, setPhysicalPayMsg] = useState('');
  const [physicalSuccess, setPhysicalSuccess] = useState(false);

  // Offer code
  const [offerCode,           setOfferCode]           = useState('');
  const [offerApplying,       setOfferApplying]        = useState(false);
  const [offerMsg,            setOfferMsg]             = useState('');
  const [offerMsgType,        setOfferMsgType]         = useState<'error' | 'success'>('error');
  const [appliedDiscount,     setAppliedDiscount]      = useState(0);   // 0 = no discount applied
  const [appliedOfferCode,    setAppliedOfferCode]     = useState('');

  // Lock tooltip
  const [showLockMsg, setShowLockMsg] = useState(false);

  // End-date gate popup
  const [showEndDatePopup, setShowEndDatePopup] = useState(false);

  // My Internships Switcher
  const [showInternshipsModal, setShowInternshipsModal] = useState(false);

  // Quiz passed weeks (from localStorage per domain)
  const [quizPassedWeeks, setQuizPassedWeeks] = useState<Set<number>>(new Set());

  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [selectedInternship, setSelectedInternship] = useState<string>('__current__');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch('/api/auth/me');
      if (!meRes.ok) { router.push('/sign-in'); return; }
      const data = await meRes.json() as { user: UserDoc, otherInternships: {id: string, domain: string}[] };
      setUser(data.user);
      if (data.otherInternships) setOtherInternships(data.otherInternships);
      
      const cr = await fetch(`/api/course?domain=${encodeURIComponent(data.user.domain)}`);
      const cd = await cr.json();
      if (cd.success) setWeeks(cd.weeks); else setNoData(true);
    } catch { router.push('/sign-in'); }
    finally { setLoading(false); }
  }, [router]);

  // Fetch payment config prices
  useEffect(() => {
    fetch('/api/admin/payment-config')
      .then(r => r.json())
      .then(d => {
        if (d.success && d.config) {
          setECertPrice(d.config.eCertPrice ?? 149);
          setECertDiscount(d.config.eCertDiscount ?? 0);
          setPhysicalCertPrice(d.config.physicalCertPrice ?? 149);
          setPhysicalCertDiscount(d.config.physicalCertDiscount ?? 0);
        }
      })
      .catch(() => {/* use defaults */});
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Load quiz pass state: DB (quizStatus) is the sole source of truth
  useEffect(() => {
    if (!user) return;
    const passed = new Set<number>();
    [1, 2, 3, 4].forEach(n => {
      if (user.quizStatus?.[`week_${n}`]?.passed === true) passed.add(n);
    });
    setQuizPassedWeeks(passed);
  }, [user]);



  const signOut = async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/'); };

  const handleSwitchDomain = async (targetId: string) => {
    setSwitchingTo(targetId);
    try {
      const res = await fetch('/api/auth/switch-domain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetDomainId: targetId })
      });
      if (res.ok) {
        setShowInternshipsModal(false);
        await loadData();
      } else {
        alert('Failed to switch internship.');
      }
    } catch {
      alert('Network error.');
    } finally {
      setSwitchingTo(null);
    }
  };

  const handleShareReferral = async () => {
    if (!user?.myReferralCode) return;
    const shareUrl = `${window.location.origin}/sign-up?ref=${user.myReferralCode}`;
    const shareData = {
      title: 'Join Skillinf Internships',
      text: 'Use my referral code to join Skillinf internships and get started!',
      url: shareUrl,
    };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch (e) { console.log('Share canceled', e); }
    } else {
      navigator.clipboard.writeText(shareUrl);
      alert('Referral link copied to clipboard!');
    }
  };

  const applyOfferCode = async () => {
    setOfferMsg('');
    if (!offerCode.trim()) { setOfferMsg('Please enter an offer code.'); setOfferMsgType('error'); return; }
    setOfferApplying(true);
    try {
      const res  = await fetch('/api/offer-code/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: offerCode.trim().toUpperCase() }),
      });
      const data = await res.json();
      if (data.success) {
        setAppliedDiscount(data.discountPercent);
        setAppliedOfferCode(offerCode.trim().toUpperCase());
        setOfferMsg(data.message);
        setOfferMsgType('success');
      } else {
        setAppliedDiscount(0);
        setAppliedOfferCode('');
        setOfferMsg(data.message || 'Invalid offer code.');
        setOfferMsgType('error');
      }
    } catch {
      setOfferMsg('Network error. Please try again.');
      setOfferMsgType('error');
    } finally {
      setOfferApplying(false);
    }
  };

  /* -- E-Certificate payment -------------------------------------------- */
  const handleCertificatePayment = async () => {
    if (!user) return;
    setPayLoad(true); setPayMsg('');
    // Calculate final price: admin discount base, then offer code on top
    const finalPrice = appliedDiscount > 0
      ? Math.max(1, Math.round(eCertFinalPrice * (1 - appliedDiscount / 100)))
      : eCertFinalPrice;
    try {
      const orderRes = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: finalPrice,
          itemName: user.domain,
          itemType: 'certificate',
          customerName: user.name,
          customerEmail: user.email,
          customerPhone: user.mobileNumber || '',
          offerCode: appliedOfferCode || undefined,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || orderData.error) {
        setPayMsg(orderData.error || 'Could not create order. Try again.');
        setPayLoad(false); return;
      }

      const { orderId, paymentSessionId } = orderData;
      const { load } = await import('@cashfreepayments/cashfree-js');
      const env = (process.env.NEXT_PUBLIC_CASHFREE_ENV || 'sandbox') as 'sandbox' | 'production';
      const cashfree = await load({ mode: env });

      cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' }).then(async (result) => {
        if (result.error) { setPayMsg(result.error.message || 'Payment failed. Try again.'); setPayLoad(false); return; }
        setPayMsg('Verifying payment...');
        const verRes = await fetch('/api/payment/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, offerCode: appliedOfferCode || undefined }),
        });
        const verData = await verRes.json();
        if (verData.success) { setPayMsg(''); setShowPayModal(false); await loadData(); }
        else { setPayMsg(verData.message || 'Could not verify payment. Contact support.'); }
        setPayLoad(false);
      });
    } catch (err) {
      setPayMsg(err instanceof Error ? err.message : 'Something went wrong.');
      setPayLoad(false);
    }
  };

  /* -- Physical Certificate payment ------------------------------------- */
  const handlePhysicalCertificatePayment = async () => {
    if (!user) return;
    const { address, mobile, district, pincode } = physicalForm;
    if (!address.trim() || !mobile.trim() || !district.trim() || !pincode.trim()) {
      setPhysicalPayMsg('Please fill in all fields.'); return;
    }
    if (!/^\d{10}$/.test(mobile.trim())) { setPhysicalPayMsg('Mobile number must be exactly 10 digits.'); return; }
    if (!/^\d{6}$/.test(pincode.trim())) { setPhysicalPayMsg('Pincode must be exactly 6 digits.'); return; }

    setPhysicalPayLoad(true); setPhysicalPayMsg('');
    try {
      const orderRes = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: physFinalPrice,
          itemName: user.domain,
          itemType: 'physical-certificate',
          customerName: user.name,
          customerEmail: user.email,
          customerPhone: mobile.trim(),
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || orderData.error) {
        setPhysicalPayMsg(orderData.error || 'Could not create order. Try again.');
        setPhysicalPayLoad(false); return;
      }

      const { orderId, paymentSessionId } = orderData;
      const { load } = await import('@cashfreepayments/cashfree-js');
      const env = (process.env.NEXT_PUBLIC_CASHFREE_ENV || 'sandbox') as 'sandbox' | 'production';
      const cashfree = await load({ mode: env });

      cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' }).then(async (result) => {
        if (result.error) { setPhysicalPayMsg(result.error.message || 'Payment failed. Try again.'); setPhysicalPayLoad(false); return; }
        setPhysicalPayMsg('Verifying payment...');
        const verRes = await fetch('/api/payment/verify-physical', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, address: address.trim(), mobile: mobile.trim(), district: district.trim(), pincode: pincode.trim() }),
        });
        const verData = await verRes.json();
        if (verData.success) {
          setPhysicalPayMsg('');
          setShowPhysicalModal(false);
          setPhysicalSuccess(true);
          await loadData();
        } else {
          setPhysicalPayMsg(verData.message || 'Could not verify payment. Contact support.');
        }
        setPhysicalPayLoad(false);
      });
    } catch (err) {
      setPhysicalPayMsg(err instanceof Error ? err.message : 'Something went wrong.');
      setPhysicalPayLoad(false);
    }
  };

  const submitLinkedin = async () => {
    setLiMsg(''); setLiLoad(true);
    try {
      const res = await fetch('/api/user/linkedin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: liUrl }) });
      const data = await res.json();
      setLiMsg(data.message);
      if (data.success) { setLiUrl(''); loadData(); }
    } catch { setLiMsg('Something went wrong.'); }
    finally { setLiLoad(false); }
  };

  const submitStep = async (weekIdx: number) => {
    if (!projectModal) return;
    const step = weekIdx + 1;
    setProjectSubmitting(true); setProjectSubmitMsg('');
    try {
      const res = await fetch('/api/user/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step, driveLink: projectDriveLink }),
      });
      const data = await res.json();
      if (data.success) {
        setProjectSubmitMsg('SUCCESS: ' + data.message);
        await loadData();
        setTimeout(closeProjectModal, 2000);
      } else {
        setProjectSubmitMsg(data.message || 'Something went wrong.');
      }
    } catch { setProjectSubmitMsg('Network error.'); }
    finally { setProjectSubmitting(false); }
  };

  /* Loading */
  if (loading) return (
    <div className={styles.loader}><div className={styles.spin} /><p>Loading your dashboard...</p></div>
  );
  if (!user) return null;

  const pct = progressPct(user);
  const allDone = user.certificateUnlocked;
  const eCertPaid = user.paymentDone;
  const physicalCertPaid = user.physicalCertificate?.paid === true;
  const physicalCertEnabled = eCertPaid && allDone;
  const initials = getInitials(user.name);

  // Discounted prices (if admin set a discount)
  const eCertFinalPrice = eCertDiscount > 0
    ? Math.max(1, Math.round(eCertPrice * (1 - eCertDiscount / 100)))
    : eCertPrice;
  const physFinalPrice  = physicalCertDiscount > 0
    ? Math.max(1, Math.round(physicalCertPrice * (1 - physicalCertDiscount / 100)))
    : physicalCertPrice;

  let cumDays = 0;
  const dueDates = weeks.map(w => { cumDays += w.deadlineDays; return addDays(user.startDate, cumDays); });

  return (
    <div className={styles.shell}>

      {/* == TOPBAR ======================================================== */}
      <header className={styles.topbar}>
        <Link href="/" className={styles.topLogo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/skillinf-logo.webp"
            alt="Skillinf"
            className={styles.topLogoImg}
          />
        </Link>
        <nav className={styles.topNav}>
          <span className={styles.topEmail}>{user.email}</span>
          <button className={styles.myInternshipsBtn} onClick={() => { setSelectedInternship('__current__'); setShowInternshipsModal(true); }}>
            My Internships
          </button>
          <button className={styles.signOutBtn} onClick={signOut}>Sign Out</button>
        </nav>
      </header>

      <div className={styles.pageBody}>

        {/* == HERO CARD ================================================== */}
        <div className={styles.heroCard}>

          {/* Left - avatar + info + progress */}
          <div className={styles.heroLeft}>
            <div className={styles.avatarWrap}>
              <div className={styles.avatar}>{initials}</div>
              <div className={styles.avatarDot} />
            </div>
            <div className={styles.heroInfo}>
              <p className={styles.heroGreet}>WELCOME BACK,</p>
              <h1 className={styles.heroName}>{user.name}</h1>
              <div className={styles.domainRow}>
                <span className={styles.heroDomain}>{user.domain}</span>
                <Link
                  href="/sign-up?addDomain=1"
                  className={styles.changeDomainBtn}
                  title="Enroll in another internship domain"
                >
                  + Add New Domain
                </Link>
              </div>
              <div className={styles.progressRow}>
                <div className={styles.progressTrack}>
                  <div className={styles.progressFill} style={{ width: `${pct}%` }} />
                </div>
                <span className={styles.progressPct}>{pct}%</span>
              </div>
              <p className={styles.progressMeta}>
                Internship Progress | {fmtDate(new Date(user.startDate))} to {fmtDate(new Date(user.endDate))}
              </p>


            </div>
          </div>

          {/* Right - actions */}
          <div className={styles.heroRight}>
            <div className={styles.heroActions}>
              {/* Download Offer Letter */}
              <button className={styles.heroActionBtn} onClick={() => downloadOfferLetter(user)}>
                <span className={styles.haBtnIcon}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                </span>
                <span className={styles.haBtnLabel}>
                  <span className={styles.haBtnTop}>Download</span>
                  <span className={styles.haBtnSub}>Offer Letter</span>
                </span>
                <span className={styles.haBtnArrow}>&rarr;</span>
              </button>

              {/* Get Physical Certificate */}
              <div className={styles.physBtnWrap}>
                <button
                  className={`${styles.heroActionBtn} ${!physicalCertEnabled ? styles.heroActionBtnLocked : ''} ${physicalCertPaid ? styles.heroActionBtnDone : ''}`}
                  onClick={() => {
                    if (!physicalCertEnabled) {
                      setShowLockMsg(true);
                      setTimeout(() => setShowLockMsg(false), 4000);
                    } else {
                      setShowPhysicalModal(true);
                    }
                  }}
                >
                  <span className={styles.haBtnIcon}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
                  </span>
                  <span className={styles.haBtnLabel}>
                    <span className={styles.haBtnTop}>{physicalCertPaid ? 'Requested' : 'Get Physical'}</span>
                    <span className={styles.haBtnSub}>{physicalCertPaid ? 'Certificate Done' : 'Certificate'}</span>
                  </span>
                  <span className={styles.haBtnArrow}>&rarr;</span>
                </button>
                {showLockMsg && (
                  <div className={styles.lockTooltip}>
                    First complete all 4 steps and get your e-certificate - only then this option will be enabled.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* == REFERRAL CARD ============================================== */}
        {user.myReferralCode && (
          <div className={styles.referralCard}>
            <div className={styles.referralCardLeft}>
              <div className={styles.referralCardIconBox}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{color:'#007a63'}}><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              </div>
              <div>
                <p className={styles.referralCardTitle}>Your Referral Code</p>
                <p className={styles.referralCardSub}>
                  Share this code with friends - when they sign up using your code, you get credit!
                </p>
                <p className={styles.referralCardSub}>
                  <span className={styles.referralNote}>Note:</span> Referred member must complete the tasks for the referral to be valid.
                </p>
              </div>
            </div>
            <div className={styles.referralCardRight}>
              <span className={styles.referralCardCode}>{user.myReferralCode}</span>
              <button className={styles.referralCardShareBtn} onClick={handleShareReferral}>Share</button>
            </div>
          </div>
        )}

        {/* == PHYSICAL CERT SUCCESS BANNER ============================== */}
        {physicalSuccess && (
          <div className={styles.physSuccessBanner}>
            <span className={styles.physSuccessIcon}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
            <div>
              <p className={styles.physSuccessTitle}>Physical Certificate Requested!</p>
              <p className={styles.physSuccessSub}>Your certificate will be delivered to your registered address within <strong>2-3 working days</strong>.</p>
            </div>
            <button className={styles.physSuccessClose} onClick={() => setPhysicalSuccess(false)}>x</button>
          </div>
        )}

        {/* Already paid - show persistent status */}
        {physicalCertPaid && !physicalSuccess && (
          <div className={styles.physSuccessBanner}>
            <span className={styles.physSuccessIcon}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
            <div>
              <p className={styles.physSuccessTitle}>Physical Certificate On Its Way!</p>
              <p className={styles.physSuccessSub}>Your certificate is being processed and will be delivered to your registered address within <strong>2-3 working days</strong>.</p>
            </div>
          </div>
        )}

        {/* == LINKEDIN CARD ============================================== */}
        {user.linkedinVerified !== true && (() => {
          const isRejected = user.linkedinVerified === false && !!user.linkedinPostUrl;
          const isPending  = user.linkedinVerified === 'pending';

          if (isRejected) {
            /* -- REJECTED state ------------------------------------------- */
            return (
              <div className={styles.linkedinCard} style={{ borderColor: '#fca5a5', background: '#fff9f9' }}>
                <div className={styles.liLeft}>
                  <div className={styles.liIconBox} style={{ background: '#ef4444' }}>
                    <span className={styles.liIcon}>in</span>
                  </div>
                  <div>
                    <p className={styles.liTitle} style={{ color: '#b91c1c' }}>
                      LinkedIn Verification Failed - Please resubmit after checking the rules below
                    </p>
                    <p className={styles.liSub} style={{ color: '#dc2626' }}>
                      Please recheck your post or article: it must contain your <strong>Skillinf Offer Letter</strong>, include the hashtag <strong>#Skillinf</strong>, and be posted on <strong>your own LinkedIn account</strong>.
                    </p>
                    {user.linkedinPostUrl && (
                      <a href={user.linkedinPostUrl} target="_blank" rel="noreferrer" className={styles.liViewLink} style={{ color: '#ef4444', marginTop: 4, display: 'inline-block' }}>
                        View rejected post &rarr;
                      </a>
                    )}
                  </div>
                </div>
                <div className={styles.liRight}>
                  <div className={styles.liInputRow}>
                    <input
                      className={styles.liInput}
                      type="url"
                      placeholder="Paste LinkedIn post / article URL..."
                      value={liUrl}
                      onChange={e => setLiUrl(e.target.value)}
                    />
                    <button
                      className={styles.liSubmitBtn}
                      style={{ background: '#dc2626' }}
                      onClick={submitLinkedin}
                      disabled={liLoad || !liUrl.trim()}
                    >
                      {liLoad ? 'Submitting...' : 'Resubmit'}
                    </button>
                  </div>
                  {liMsg && <p className={styles.liMsg}>{liMsg}</p>}
                </div>
              </div>
            );
          }


          /* -- PENDING / NOT-SUBMITTED state ---------------------------- */
          return (
            <div className={styles.linkedinCard}>
              <div className={styles.liLeft}>
                <div className={styles.liIconBox}>
                  <span className={styles.liIcon}>in</span>
                </div>
                <div>
                  <p className={styles.liTitle}>
                    {isPending ? 'LinkedIn Verification Under Review' : 'LinkedIn Verification Required'}
                  </p>
                  <p className={styles.liSub}>
                    {isPending
                      ? 'Our team will verify within 3-4 hours. Step 1 unlocks on approval.'
                      : 'Share your offer letter on LinkedIn with #Skillinf to unlock your course steps.'}
                  </p>
                </div>
              </div>
              {!isPending && (
                <div className={styles.liRight}>
                  <div className={styles.liInputRow}>
                    <input className={styles.liInput} type="url"
                      placeholder="Paste LinkedIn post / article URL..."
                      value={liUrl} onChange={e => setLiUrl(e.target.value)} />
                    <button className={styles.liSubmitBtn} onClick={submitLinkedin} disabled={liLoad || !liUrl.trim()}>
                      {liLoad ? 'Submitting...' : 'Submit'}
                    </button>
                  </div>
                  {liMsg && <p className={styles.liMsg}>{liMsg}</p>}
                </div>
              )}
              {isPending && user.linkedinPostUrl && (
                <a href={user.linkedinPostUrl} target="_blank" rel="noreferrer" className={styles.liViewLink}>
                  View submitted post &rarr;
                </a>
              )}
            </div>
          );
        })()}

        {/* == STEPS SECTION ============================================== */}
        <div className={styles.stepsSection}>
          <div className={styles.stepsSectionHead}>
            <div>
              <h2 className={styles.stepsSectionTitle}>Course Journey</h2>
              <p className={styles.stepsSectionSub}>Complete each step sequentially to unlock your certificate</p>
            </div>
            <span className={styles.stepsCount}>{['step1', 'step2', 'step3', 'step4'].filter(k => user.steps[k as keyof typeof user.steps]).length} / 4 completed</span>
          </div>



          {noData ? (
            <div className={styles.noDataBox}>
              <p> No course content found for <strong>{user.domain}</strong>.</p>
              <p>Ask your admin to add this domain in Company Internships.</p>
            </div>
          ) : (
            <div className={styles.stepsGrid}>
              {weeks.map((week, idx) => {
                const n = (idx + 1) as 1 | 2 | 3 | 4;
                const available = isStepAvailable(user, n);
                const done = user.steps[`step${n}` as keyof typeof user.steps];
                const dueDate = dueDates[idx];
                const dl = daysLeft(dueDate);

                return (
                  <div key={n} className={`${styles.stepCard} ${done ? styles.stepDone : !available ? styles.stepLocked : styles.stepActive}`}>

                    <div className={styles.scTop}>
                      <div className={`${styles.scNum} ${done ? styles.scNumDone : !available ? styles.scNumLocked : styles.scNumActive}`}>{done ? (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>) : n}</div>
                      <span className={done ? styles.badgeDone : available ? styles.badgeAvail : styles.badgeLocked}>
                        {done ? 'Completed' : available ? 'Available' : 'Locked'}
                      </span>
                    </div>

                    <div className={styles.scDue}>
                      
                      <span className={styles.scDueText}>Due {fmtDate(dueDate)}</span>
                      {dl > 0 && !done && <span className={styles.scDaysLeft}>{dl}d left</span>}
                      {dl === 0 && !done && <span className={`${styles.scDaysLeft} ${styles.overdue}`}>Overdue</span>}
                    </div>

                    <h3 className={styles.scTitle}>{user.domain} - Week {n}</h3>

                    <a
                      href={`/tutorial/${encodeURIComponent(user.domain)}/${n}`}
                      className={`${styles.ytBtn} ${!available ? styles.ytDisabled : ''}`}
                      onClick={e => !available && e.preventDefault()}
                    >
                      <span className={styles.ytPlay}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                      </span> Watch Task Tutorial
                    </a>

                    <p className={styles.scDesc}>{week.whatYouLearn}</p>

                    <div className={styles.features}>
                      <p className={styles.featTitle}>Key Features</p>
                      <ul className={styles.featList}>
                        {week.keyFeatures.slice(0, 4).map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    </div>

                    <div className={styles.scBottom}>
                      {done ? (
                        <div className={styles.doneRow}>
                          <span className={styles.doneIcon}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span> Work submitted &amp; verified
                          {user.submissions[`step${n}` as keyof typeof user.submissions] && (
                            <a href={user.submissions[`step${n}` as keyof typeof user.submissions]!}
                              target="_blank" rel="noreferrer" className={styles.viewLink}>- View</a>
                          )}
                        </div>
                      ) : user.submissions[`step${n}` as keyof typeof user.submissions] ? (
                        /* Submitted but pending admin review */
                        <div className={styles.verifyingRow}>
                          <span className={styles.verifyingDot} />
                          <div>
                            <p className={styles.verifyingTitle}>Submitted - Under Review</p>
                            <p className={styles.verifyingText}>Admin will verify your project and unlock the next step.</p>
                            <a href={user.submissions[`step${n}` as keyof typeof user.submissions]!}
                              target="_blank" rel="noreferrer" className={styles.viewLink} style={{marginTop:4,display:'inline-block'}}>View submitted link &rarr;</a>
                          </div>
                        </div>
                      ) : (
                        <>
                          {stepMsgs[idx] && <p className={styles.stepErrMsg}>{stepMsgs[idx]}</p>}

                          {/* Take a Quiz button — shown if week has questions and step is available */}
                          {available && (week.quizQuestions?.length ?? 0) > 0 && (
                            <a
                              href={`/quiz/${encodeURIComponent(user.domain)}/${n}`}
                              className={styles.quizBtn}
                            >
                              Take a Quiz
                            </a>
                          )}

                          {/* Project Guidance link — locked (red) until quiz passed */}
                          {available && week.projectGuidance?.trim() && (() => {
                            const hasQuiz = (week.quizQuestions?.length ?? 0) > 0;
                            const unlocked = !hasQuiz || quizPassedWeeks.has(n);
                            if (unlocked) {
                              return (
                                <a
                                  href={`/guidance/${encodeURIComponent(user.domain)}/${n}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={styles.guidanceLink}
                                >
                                  Project Guidance Details &rarr; View
                                </a>
                              );
                            }
                            return <GuidanceLockLink domain={user.domain} week={n} />;
                          })()}

                          {(() => {
                            const hasQuiz    = (week.quizQuestions?.length ?? 0) > 0;
                            const quizPassed = !hasQuiz || quizPassedWeeks.has(n);
                            const quizLocked = available && !quizPassed;

                            if (quizLocked) {
                              return <SubmitLockLink week={n} />;
                            }
                            return (
                              <button
                                className={`${styles.submitBtn} ${!available ? styles.submitBtnLocked : ''}`}
                                disabled={!available || stepLoads[idx]}
                                onClick={() => available && openProjectModal(idx)}
                              >
                                {stepLoads[idx] ? 'Submitting\u2026' : !available ? '\uD83D\uDD12 Locked' : 'Submit Project'}
                              </button>
                            );
                          })()}
                          {/* WhatsApp mentor button - only shown when step is available */}
                          {available && (
                            <a
                              href={`https://wa.me/919342637290?text=${encodeURIComponent(`Hi, I am ${user.name} (${user.domain} Internship)\n\nI have a doubt regarding:\nWeek ${n} - ${week.projectTitle?.trim() || `Week ${n} Project`}\n\nPlease help me clarify my doubt.`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.mentorWaBtn}
                              id={`mentor-wa-btn-step-${n}`}
                            >
                              <svg width="16" height="16" viewBox="0 0 32 32" fill="currentColor"><path d="M16 0C7.163 0 0 7.163 0 16c0 2.824.738 5.476 2.027 7.789L0 32l8.438-2.012A15.93 15.93 0 0 0 16 32c8.837 0 16-7.163 16-16S24.837 0 16 0zm0 29.333a13.28 13.28 0 0 1-6.773-1.854l-.485-.288-5.012 1.195 1.234-4.883-.317-.5A13.28 13.28 0 0 1 2.667 16C2.667 8.636 8.636 2.667 16 2.667S29.333 8.636 29.333 16 23.364 29.333 16 29.333zm7.293-9.907c-.4-.2-2.364-1.165-2.73-1.299-.367-.133-.633-.2-.9.2-.266.4-1.032 1.299-1.266 1.565-.233.267-.466.3-.866.1-.4-.2-1.688-.623-3.216-1.984-1.188-1.06-1.99-2.37-2.224-2.77-.233-.4-.025-.616.175-.815.18-.18.4-.467.6-.7.2-.234.267-.4.4-.666.133-.267.067-.5-.033-.7-.1-.2-.9-2.168-1.233-2.967-.326-.78-.656-.674-.9-.686l-.766-.013c-.267 0-.7.1-1.067.5-.367.4-1.4 1.368-1.4 3.335s1.433 3.868 1.633 4.135c.2.266 2.82 4.303 6.832 6.034.955.412 1.7.658 2.28.842.958.305 1.83.262 2.52.159.769-.115 2.364-.966 2.697-1.9.333-.934.333-1.734.233-1.9-.1-.167-.367-.267-.767-.467z"/></svg>
                              Connect &amp; clarify your doubts with domain mentor
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* == CERTIFICATE BANNER ========================================= */}

        <div className={styles.certBanner}>
          <div className={styles.certBannerLeft}>
            <span className={styles.certBannerIcon}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
            </span>
            <div>
              <p className={styles.certBannerTitle}>Get Your E-Certificate</p>
              <p className={styles.certBannerSub}>
                {eCertPaid
                  ? 'Payment complete - click to download your certificate!'
                  : allDone
                    ? 'All steps complete! Click to unlock your certificate.'
                    : 'Complete all 4 course steps to unlock your certificate.'}
              </p>
            </div>
          </div>
          <button
            className={styles.certBannerBtn}
            disabled={(!allDone && !eCertPaid) || payLoad}
            onClick={() => {
              if (eCertPaid) {
                // Date gate: current date must be >= internship end date
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const endDate = new Date(user.endDate);
                endDate.setHours(0, 0, 0, 0);
                if (today >= endDate) {
                  downloadCertificate(user);
                } else {
                  setShowEndDatePopup(true);
                }
              } else {
                setShowPayModal(true);
              }
            }}
          >
            {eCertPaid
              ? 'Download Certificate'
              : allDone
                ? 'Get Certificate'
                : 'Complete all steps first'}
          </button>
        </div>

        {/* == E-CERT PAYMENT MODAL ======================================= */}
        {showPayModal && (
          <div className={styles.payOverlay} onClick={() => { if (!payLoad) setShowPayModal(false); }}>
            <div className={styles.payCard} onClick={e => e.stopPropagation()}>
              <button className={styles.payClose} onClick={() => { if (!payLoad) { setShowPayModal(false); setPayMsg(''); setOfferCode(''); setOfferMsg(''); setAppliedDiscount(0); setAppliedOfferCode(''); } }}>x</button>
              <div className={styles.payIcon}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
              </div>
              <h2 className={styles.payTitle}>Unlock Your Certificate</h2>
              <p className={styles.paySub}>One-time payment for your <strong>{user.domain}</strong> internship certificate</p>

              {/* Price box - shows admin discount + offer code discount */}
              <div className={styles.payPriceBox}>
                {(eCertDiscount > 0 || appliedDiscount > 0) ? (
                  <>
                    <span className={styles.payAmountStrike}>Rs. {eCertPrice}</span>
                    <span className={styles.payAmount}>Rs. {Math.max(1, Math.round(eCertFinalPrice * (1 - appliedDiscount / 100)))}</span>
                    <span className={styles.payPriceNote}>
                      {appliedDiscount > 0 && eCertDiscount > 0 ? `Offer ${appliedDiscount}% + ${eCertDiscount}% admin discount applied` : appliedDiscount > 0 ? `${appliedDiscount}% offer applied` : `${eCertDiscount}% off applied`} - One-time
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.payAmount}>Rs. {eCertPrice}</span>
                    <span className={styles.payPriceNote}>One-time - All inclusive</span>
                  </>
                )}
              </div>

              <ul className={styles.payFeatures}>
                <li>Verified Digital Certificate</li>
                <li>LinkedIn-shareable credential</li>
                <li>Instant download after payment</li>
                <li>Skillinf MSME-registered seal</li>
              </ul>

              {/* Offer code input */}
              <div className={styles.offerRow}>
                <input
                  id="offer-code-input"
                  className={styles.offerInput}
                  type="text"
                  placeholder="Enter your offer code"
                  value={offerCode}
                  onChange={e => { setOfferCode(e.target.value.toUpperCase()); setOfferMsg(''); }}
                  disabled={payLoad || appliedDiscount > 0}
                />
              </div>
              {offerMsg && (
                <p className={appliedDiscount > 0 ? styles.offerMsgSuccess : styles.offerMsgError}>
                  {offerMsg}
                </p>
              )}

              {payMsg && <p className={styles.payMsg}>{payMsg}</p>}

              {/* Apply + Pay buttons */}
              <div className={styles.payBtnRow}>
                <button
                  id="offer-apply-btn"
                  className={styles.offerApplyBtn}
                  onClick={appliedDiscount > 0 ? () => { setAppliedDiscount(0); setAppliedOfferCode(''); setOfferCode(''); setOfferMsg(''); } : applyOfferCode}
                  disabled={payLoad || offerApplying}
                >
                  {offerApplying ? '...' : appliedDiscount > 0 ? 'x Remove' : 'Apply'}
                </button>
                <button
                  id="pay-btn"
                  className={styles.payBtn}
                  style={{ margin: 0, flex: 1 }}
                  disabled={payLoad}
                  onClick={handleCertificatePayment}
                >
                  {payLoad
                    ? 'Processing...'
                    : appliedDiscount > 0
                      ? `Pay Rs. ${Math.max(1, Math.round(eCertFinalPrice * (1 - appliedDiscount / 100)))} with Cashfree`
                      : `Pay Rs. ${eCertFinalPrice} with Cashfree`}
                </button>
              </div>
              <p className={styles.payFooter}>Secured by Cashfree - UPI - Cards - Net Banking</p>
            </div>
          </div>
        )}

        {/* == PHYSICAL CERT MODAL ======================================== */}
        {showPhysicalModal && (
          <div className={styles.payOverlay} onClick={() => { if (!physicalPayLoad) setShowPhysicalModal(false); }}>
            <div className={styles.physCard} onClick={e => e.stopPropagation()}>
              <button className={styles.payClose} onClick={() => { if (!physicalPayLoad) { setShowPhysicalModal(false); setPhysicalPayMsg(''); } }}>x</button>
              <div className={styles.payIcon}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
              </div>
              <h2 className={styles.payTitle}>Get Physical Certificate</h2>
              <p className={styles.paySub}>We&apos;ll courier your certificate directly to your address within <strong>2-3 working days</strong>.</p>
              <div className={styles.payPriceBox}>
                {physicalCertDiscount > 0 ? (
                  <>
                    <span className={styles.payAmountStrike}>Rs. {physicalCertPrice}</span>
                    <span className={styles.payAmount}>Rs. {physFinalPrice}</span>
                    <span className={styles.payPriceNote}>{physicalCertDiscount}% off applied - Includes delivery</span>
                  </>
                ) : (
                  <>
                    <span className={styles.payAmount}>Rs. {physicalCertPrice}</span>
                    <span className={styles.payPriceNote}>Includes delivery - All inclusive</span>
                  </>
                )}
              </div>
              <div className={styles.physForm}>
                <label className={styles.physLabel}>Full Delivery Address</label>
                <textarea
                  className={styles.physTextarea}
                  placeholder="House No., Street, Area, Landmark..."
                  rows={3}
                  value={physicalForm.address}
                  onChange={e => setPhysicalForm(f => ({ ...f, address: e.target.value }))}
                />
                <div className={styles.physRow}>
                  <div className={styles.physFieldGroup}>
                    <label className={styles.physLabel}>Mobile Number</label>
                    <input
                      className={styles.physInput}
                      type="tel"
                      placeholder="10-digit mobile"
                      maxLength={10}
                      value={physicalForm.mobile}
                      onChange={e => setPhysicalForm(f => ({ ...f, mobile: e.target.value.replace(/\D/g, '') }))}
                    />
                  </div>
                  <div className={styles.physFieldGroup}>
                    <label className={styles.physLabel}>Pincode</label>
                    <input
                      className={styles.physInput}
                      type="tel"
                      placeholder="6-digit pincode"
                      maxLength={6}
                      value={physicalForm.pincode}
                      onChange={e => setPhysicalForm(f => ({ ...f, pincode: e.target.value.replace(/\D/g, '') }))}
                    />
                  </div>
                </div>
                <label className={styles.physLabel}>District</label>
                <input
                  className={styles.physInput}
                  type="text"
                  placeholder="Your district"
                  value={physicalForm.district}
                  onChange={e => setPhysicalForm(f => ({ ...f, district: e.target.value }))}
                />
              </div>
              {physicalPayMsg && <p className={styles.payMsg}>{physicalPayMsg}</p>}
              <button className={styles.payBtn} disabled={physicalPayLoad} onClick={handlePhysicalCertificatePayment}>
                {physicalPayLoad ? 'Processing...' : `Pay Rs. ${physFinalPrice} & Get Physical Certificate`}
              </button>
              <p className={styles.payFooter}>Secured by Cashfree - UPI - Cards - Net Banking</p>
            </div>
          </div>
        )}

        {/* == MY INTERNSHIPS MODAL ========================================== */}
        {showInternshipsModal && (
          <div className={styles.modalOverlay} onClick={() => setShowInternshipsModal(false)}>
            <div className={styles.modalContent} onClick={e => e.stopPropagation()}>

              {/* Header */}
              <div className={styles.miHeader}>
                <div>
                  <h2 className={styles.miTitle}>My Internships</h2>
                  <p className={styles.miSub}>Select a domain to switch your active internship</p>
                </div>
                <button className={styles.miClose} onClick={() => setShowInternshipsModal(false)}>x</button>
              </div>

              {/* Internship list - current first, then others */}
              <div className={styles.miList}>
                {/* Current active domain */}
                <div
                  className={`${styles.miItem} ${selectedInternship === '__current__' ? styles.miItemSelected : ''}`}
                  onClick={() => setSelectedInternship('__current__')}
                >
                  <div className={styles.miItemLeft}>
                    <span className={styles.miDot} />
                    <span className={styles.miDomainName}>{user.domain}</span>
                  </div>
                  <span className={styles.miCurrentBadge}>Active</span>
                </div>

                {/* Other enrolled domains */}
                {otherInternships.map(intern => (
                  <div
                    key={intern.id}
                    className={`${styles.miItem} ${selectedInternship === intern.id ? styles.miItemSelected : ''}`}
                    onClick={() => setSelectedInternship(intern.id)}
                  >
                    <div className={styles.miItemLeft}>
                      <span className={styles.miDotInactive} />
                      <span className={styles.miDomainName}>{intern.domain}</span>
                    </div>
                  </div>
                ))}

                {otherInternships.length === 0 && (
                  <p className={styles.miEmpty}>You are enrolled in only one internship right now.</p>
                )}
              </div>

              {/* Actions */}
              <div className={styles.miActions}>
                <button
                  className={styles.miSwitchBtn}
                  disabled={!selectedInternship || selectedInternship === '__current__' || !!switchingTo}
                  onClick={() => selectedInternship && selectedInternship !== '__current__' && handleSwitchDomain(selectedInternship)}
                >
                  {switchingTo ? 'Switching...' : 'Switch to Selected'}
                </button>

                <Link href="/sign-up?addDomain=1" className={styles.miAddBtn} onClick={() => setShowInternshipsModal(false)}>
                  + Add New Domain
                </Link>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* == END-DATE GATE POPUP ========================================== */}
      {showEndDatePopup && (
        <div className={styles.edOverlay} onClick={() => setShowEndDatePopup(false)}>
          <div className={styles.edCard} onClick={e => e.stopPropagation()}>
            <span className={styles.edIcon}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            </span>
            <p className={styles.edTitle}>Internship Not Yet Completed</p>
            <p className={styles.edBody}>
              Your certificate will be available for download once your internship end date is reached.
            </p>
            <span className={styles.edEndDate}>
              Your End Date: {fmtDate(new Date(user.endDate))}
            </span>
            <p className={styles.edNote}>
              Please wait until your internship end date to download your certificate.
              We will <strong>automatically send you an email</strong> to{' '}
              <strong>{user.email}</strong> on that day notifying you that your certificate
              download is unlocked. If you believe this is an error, please contact{' '}
              <a href="mailto:support@skillinf.in" target="_blank" rel="noreferrer">
                Skillinf Support
              </a>
              .
            </p>
            <button className={styles.edClose} onClick={() => setShowEndDatePopup(false)}>
              Got it
            </button>
            <p className={styles.edSupport}>
              Need help?{' '}
              <a href="mailto:support@skillinf.in" target="_blank" rel="noreferrer">
                Contact Skillinf Support
              </a>
            </p>
          </div>
        </div>
      )}

      {/* == PROJECT SUBMIT MODAL ======================================== */}
      {projectModal?.open && (() => {
        const w = weeks[projectModal.weekIdx];
        return (
          <div className={styles.projOverlay} onClick={closeProjectModal}>
            <div className={styles.projModal} onClick={e => e.stopPropagation()}>
              <button className={styles.projModalClose} onClick={closeProjectModal}>x</button>

              {/* Project info from admin */}
              <h2 className={styles.projModalTitle}>
                {w.projectTitle?.trim() ? w.projectTitle : `Week ${projectModal.weekIdx + 1} - Project Submission`}
              </h2>
              {w.projectDescription?.trim() ? (
                <p className={styles.projModalDesc}>{w.projectDescription}</p>
              ) : (
                <p className={styles.projModalDescMuted}>No project description added by admin yet.</p>
              )}

              <div className={styles.projDivider} />

              {/* Drive link input */}
              <label className={styles.projLabel} htmlFor="proj-drive-link">
                Upload your project Git / Drive link
              </label>
              <input
                id="proj-drive-link"
                type="url"
                className={styles.projInput}
                placeholder="Paste Google Drive / project link..."
                value={projectDriveLink}
                onChange={e => { setProjectDriveLink(e.target.value); setProjectSubmitMsg(''); }}
              />


              {projectSubmitMsg && (
                <p className={projectSubmitMsg.startsWith('SUCCESS:') ? styles.projSuccess : styles.projError}>
                  {projectSubmitMsg}
                </p>
              )}

              <div className={styles.projActions}>
                <button className={styles.projCancelBtn} onClick={closeProjectModal} disabled={projectSubmitting}>
                  Cancel
                </button>
                <button
                  id="submit-project-for-review-btn"
                  className={styles.projSubmitBtn}
                  disabled={projectSubmitting || !projectDriveLink.trim()}
                  onClick={() => submitStep(projectModal.weekIdx)}
                >
                  {projectSubmitting ? 'Submitting...' : 'Submit for Review'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
}


