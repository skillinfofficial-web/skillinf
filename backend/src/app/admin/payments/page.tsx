'use client';

import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  CreditCard,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Save,
  Plus,
  Building2,
  Mail,
  Upload,
  X,
  Pencil,
  Trash2,
  Search,
} from 'lucide-react';
import styles from './Payments.module.css';

interface PriceConfig {
  eCertPrice: number;
  eCertDiscount: number;
  physicalCertPrice: number;
  physicalCertDiscount: number;
}

interface CustomRule {
  _id: string;
  targetType: 'college' | 'email';
  label: string;
  collegeName: string;
  collegeNames?: string[];
  emails: string[];
  eCertPrice: number;
  eCertDiscount: number;
  physicalCertPrice: number;
  physicalCertDiscount: number;
  active: boolean;
}

function normalizeCollegeKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmailsFromText(raw: string): { valid: string[]; invalidCount: number } {
  const tokens = raw.split(/[\s,;]+/);
  const seen = new Set<string>();
  let invalidCount = 0;
  for (const t of tokens) {
    const cleaned = t.trim().replace(/^["']|["']$/g, '').toLowerCase();
    if (!cleaned) continue;
    if (EMAIL_REGEX.test(cleaned)) {
      seen.add(cleaned);
    } else {
      invalidCount++;
    }
  }
  return { valid: Array.from(seen), invalidCount };
}

function calcFinalPrice(price: number | '', discount: number | ''): number | null {
  if (price === '' || discount === '' || Number(discount) <= 0) return null;
  return Math.max(1, Math.round(Number(price) * (1 - Number(discount) / 100)));
}

export default function PaymentsPage() {
  /* Common prices */
  const [eCertPrice, setECertPrice] = useState<number | ''>('');
  const [eCertDiscount, setECertDiscount] = useState<number | ''>('');
  const [physicalCertPrice, setPhysicalCertPrice] = useState<number | ''>('');
  const [physicalCertDiscount, setPhysicalCertDiscount] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  /* Custom College & Email pricing rules */
  const [customRules, setCustomRules] = useState<CustomRule[]>([]);
  const [registeredColleges, setRegisteredColleges] = useState<string[]>([]);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleTargetType, setRuleTargetType] = useState<'college' | 'email'>('college');
  const [ruleLabel, setRuleLabel] = useState('');
  const [selectedColleges, setSelectedColleges] = useState<string[]>([]);
  const [collegeManualInput, setCollegeManualInput] = useState('');
  const [collegeSearch, setCollegeSearch] = useState('');
  const [ruleEmailText, setRuleEmailText] = useState('');
  const [uploadedCsvInfo, setUploadedCsvInfo] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [ruleECertPrice, setRuleECertPrice] = useState<number | ''>('');
  const [ruleECertDiscount, setRuleECertDiscount] = useState<number | ''>('');
  const [rulePhysPrice, setRulePhysPrice] = useState<number | ''>('');
  const [rulePhysDiscount, setRulePhysDiscount] = useState<number | ''>('');
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleError, setRuleError] = useState('');
  const [ruleSuccess, setRuleSuccess] = useState('');
  const [expandedRuleEmails, setExpandedRuleEmails] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/payment-config');
      const d = await r.json();
      if (d.success && d.config) {
        const cfg = d.config as PriceConfig;
        setECertPrice(cfg.eCertPrice ?? 149);
        setECertDiscount(cfg.eCertDiscount ?? '');
        setPhysicalCertPrice(cfg.physicalCertPrice ?? 149);
        setPhysicalCertDiscount(cfg.physicalCertDiscount ?? '');
        setCustomRules(Array.isArray(d.customRules) ? d.customRules : []);
        setRegisteredColleges(Array.isArray(d.colleges) ? d.colleges : []);
      } else {
        setError(d.message || 'Failed to load config.');
      }
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const parsedRuleEmails = useMemo(() => parseEmailsFromText(ruleEmailText), [ruleEmailText]);

  const collegeSuggestions = useMemo(() => {
    const q = collegeSearch.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!registeredColleges.length) return [];
    if (!q) return registeredColleges;

    const startsWith: string[] = [];
    const contains: string[] = [];
    for (const c of registeredColleges) {
      const lower = c.toLowerCase();
      if (lower.startsWith(q)) startsWith.push(c);
      else if (lower.includes(q)) contains.push(c);
    }
    return [...startsWith, ...contains];
  }, [registeredColleges, collegeSearch]);

  /* Derived previews */
  const eCertFinal = calcFinalPrice(eCertPrice, eCertDiscount);
  const physFinal = calcFinalPrice(physicalCertPrice, physicalCertDiscount);
  const ruleECertFinal = calcFinalPrice(ruleECertPrice, ruleECertDiscount);
  const rulePhysFinal = calcFinalPrice(rulePhysPrice, rulePhysDiscount);

  const handleSaveCommon = async () => {
    if (eCertPrice === '' || physicalCertPrice === '') {
      setError('Both prices are required.');
      return;
    }
    if (Number(eCertPrice) < 1 || Number(physicalCertPrice) < 1) {
      setError('Prices must be at least Rs. 1.');
      return;
    }
    if (eCertDiscount !== '' && (Number(eCertDiscount) < 0 || Number(eCertDiscount) > 99)) {
      setError('E-certificate discount must be 0–99%.');
      return;
    }
    if (physicalCertDiscount !== '' && (Number(physicalCertDiscount) < 0 || Number(physicalCertDiscount) > 99)) {
      setError('Physical certificate discount must be 0–99%.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/payment-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eCertPrice: Number(eCertPrice),
          eCertDiscount: eCertDiscount === '' ? 0 : Number(eCertDiscount),
          physicalCertPrice: Number(physicalCertPrice),
          physicalCertDiscount: physicalCertDiscount === '' ? 0 : Number(physicalCertDiscount),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess('Common prices updated! Non-custom students will see these prices immediately.');
        setTimeout(() => setSuccess(''), 5000);
      } else {
        setError(data.message || 'Failed to save.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const openAddRule = () => {
    setEditingRuleId(null);
    setRuleTargetType('college');
    setRuleLabel('');
    setSelectedColleges([]);
    setCollegeManualInput('');
    setCollegeSearch('');
    setRuleEmailText('');
    setUploadedCsvInfo('');
    setRuleECertPrice(eCertPrice !== '' ? eCertPrice : 149);
    setRuleECertDiscount(eCertDiscount !== '' ? eCertDiscount : 0);
    setRulePhysPrice(physicalCertPrice !== '' ? physicalCertPrice : 149);
    setRulePhysDiscount(physicalCertDiscount !== '' ? physicalCertDiscount : 0);
    setRuleError('');
    setRuleSuccess('');
    setShowRuleForm(true);
  };

  const openEditRule = (rule: CustomRule) => {
    setEditingRuleId(rule._id);
    setRuleTargetType(rule.targetType);
    setRuleLabel(rule.label || '');
    const initialColleges =
      Array.isArray(rule.collegeNames) && rule.collegeNames.length > 0
        ? rule.collegeNames
        : rule.collegeName
          ? [rule.collegeName]
          : [];
    setSelectedColleges(initialColleges);
    setCollegeManualInput('');
    setCollegeSearch('');
    setRuleEmailText((rule.emails || []).join('\n'));
    setUploadedCsvInfo('');
    setRuleECertPrice(rule.eCertPrice);
    setRuleECertDiscount(rule.eCertDiscount || 0);
    setRulePhysPrice(rule.physicalCertPrice);
    setRulePhysDiscount(rule.physicalCertDiscount || 0);
    setRuleError('');
    setRuleSuccess('');
    setShowRuleForm(true);
  };

  const addCollegesToSelection = (items: string[]) => {
    setSelectedColleges((prev) => {
      const seen = new Map<string, string>();
      for (const c of prev) seen.set(normalizeCollegeKey(c), c);
      for (const raw of items) {
        const cleaned = raw.trim().replace(/\s+/g, ' ');
        const norm = normalizeCollegeKey(cleaned);
        if (norm && !seen.has(norm)) seen.set(norm, cleaned);
      }
      return Array.from(seen.values());
    });
    setRuleError('');
  };

  const toggleCollegeSelection = (college: string) => {
    const targetNorm = normalizeCollegeKey(college);
    setSelectedColleges((prev) => {
      const exists = prev.some((c) => normalizeCollegeKey(c) === targetNorm);
      if (exists) {
        return prev.filter((c) => normalizeCollegeKey(c) !== targetNorm);
      }
      return [...prev, college];
    });
    setRuleError('');
  };

  const handleAddManualColleges = () => {
    const parts = collegeManualInput
      .split(/[\n,;]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    addCollegesToSelection(parts);
    setCollegeManualInput('');
  };

  const processCsvFile = async (file: File) => {
    setRuleError('');
    try {
      const text = await file.text();
      const fromFile = parseEmailsFromText(text);
      if (fromFile.valid.length === 0) {
        setRuleError(`No valid student emails found inside "${file.name}".`);
        return;
      }
      const existing = parseEmailsFromText(ruleEmailText).valid;
      const merged = Array.from(new Set([...existing, ...fromFile.valid]));
      setRuleEmailText(merged.join('\n'));
      setUploadedCsvInfo(`Loaded ${fromFile.valid.length} email${fromFile.valid.length > 1 ? 's' : ''} from ${file.name}`);
    } catch {
      setRuleError('Could not read the selected file.');
    }
  };

  const handleRemoveEmailChip = (emailToRemove: string) => {
    const remaining = parsedRuleEmails.valid.filter((em) => em !== emailToRemove);
    setRuleEmailText(remaining.join('\n'));
  };

  const handleSaveRule = async () => {
    setRuleError('');
    setRuleSuccess('');

    if (ruleTargetType === 'college' && selectedColleges.length === 0) {
      setRuleError('Please select or add at least one college name.');
      return;
    }
    if (ruleTargetType === 'email' && parsedRuleEmails.valid.length === 0) {
      setRuleError('Please enter or upload at least one valid student email ID.');
      return;
    }
    if (ruleECertPrice === '' || rulePhysPrice === '') {
      setRuleError('Both E-Certificate and Physical Certificate prices are required.');
      return;
    }
    if (Number(ruleECertPrice) < 1 || Number(rulePhysPrice) < 1) {
      setRuleError('Prices must be at least Rs. 1.');
      return;
    }
    if (ruleECertDiscount !== '' && (Number(ruleECertDiscount) < 0 || Number(ruleECertDiscount) > 99)) {
      setRuleError('E-certificate discount must be 0–99%.');
      return;
    }
    if (rulePhysDiscount !== '' && (Number(rulePhysDiscount) < 0 || Number(rulePhysDiscount) > 99)) {
      setRuleError('Physical certificate discount must be 0–99%.');
      return;
    }

    setRuleSaving(true);
    try {
      const url = editingRuleId
        ? `/api/payment-config/rules/${editingRuleId}`
        : '/api/payment-config/rules';
      const res = await fetch(url, {
        method: editingRuleId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: ruleTargetType,
          label: ruleLabel.trim(),
          collegeNames: selectedColleges,
          collegeName: selectedColleges[0] ?? '',
          emails: parsedRuleEmails.valid,
          eCertPrice: Number(ruleECertPrice),
          eCertDiscount: ruleECertDiscount === '' ? 0 : Number(ruleECertDiscount),
          physicalCertPrice: Number(rulePhysPrice),
          physicalCertDiscount: rulePhysDiscount === '' ? 0 : Number(rulePhysDiscount),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setRuleError(data.message || 'Failed to save custom pricing rule.');
        return;
      }

      if (editingRuleId) {
        setCustomRules((prev) => prev.map((r) => (r._id === editingRuleId ? data.rule : r)));
        setRuleSuccess('Custom pricing rule updated!');
      } else {
        setCustomRules((prev) => [data.rule, ...prev]);
        setRuleSuccess('Custom pricing rule added!');
      }
      setShowRuleForm(false);
      setEditingRuleId(null);
      setTimeout(() => setRuleSuccess(''), 5000);
    } catch {
      setRuleError('Network error while saving custom pricing rule.');
    } finally {
      setRuleSaving(false);
    }
  };

  const handleDeleteRule = async (rule: CustomRule) => {
    const ruleCollegesCount = (rule.collegeNames?.length || (rule.collegeName ? 1 : 0));
    const targetDesc = rule.targetType === 'college'
      ? (ruleCollegesCount > 1 ? `${ruleCollegesCount} colleges` : `college "${rule.collegeName}"`)
      : `${rule.emails.length} student email(s)`;
    if (!window.confirm(`Delete custom pricing rule for ${targetDesc}? Matching students will revert to Common Prices.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/payment-config/rules/${rule._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setCustomRules((prev) => prev.filter((r) => r._id !== rule._id));
        setRuleSuccess('Custom pricing rule removed.');
        setTimeout(() => setRuleSuccess(''), 4000);
      } else {
        setRuleError(data.message || 'Could not delete rule.');
      }
    } catch {
      setRuleError('Network error while deleting rule.');
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Payment Settings</h1>
          <p className={styles.description}>
            Configure Common Prices for all students and set custom E-Certificate / Physical Certificate
            prices for specific Colleges or Student Email IDs.
          </p>
        </div>
        <div className={styles.headerIcon}>
          <CreditCard size={28} />
        </div>
      </header>

      {loading && (
        <div className={styles.stateBox}>
          <Loader2 size={26} className={styles.spinner} />
          <p>Loading configuration...</p>
        </div>
      )}

      {!loading && (
        <>
          {/* ── 1. COMMON PRICE SETTINGS ───────────────────────────────── */}
          <div className={styles.formCard}>
            <div className={styles.sectionTopRow}>
              <div>
                <h2 className={styles.sectionTitle}>
                  Common Price Settings
                  <span className={styles.commonBadge}>Default</span>
                </h2>
                <p className={styles.sectionSub}>
                  Shown to all students unless their email or college has a custom pricing rule below.
                </p>
              </div>
            </div>

            <div className={styles.formGrid}>
              {/* E-Certificate Common */}
              <div className={styles.priceBlock}>
                <div className={styles.priceBlockHeader}>
                  <div className={styles.priceIconSvg}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 12l2 2 4-4" />
                    </svg>
                  </div>
                  <div>
                    <p className={styles.priceLabel}>E-Certificate Price</p>
                    <p className={styles.priceHint}>Default digital certificate fee</p>
                  </div>
                </div>

                <div className={styles.inputWrap}>
                  <span className={styles.rupeeSign}>Rs.</span>
                  <input
                    id="eCertPrice"
                    className={styles.priceInput}
                    type="number"
                    min={1}
                    max={9999}
                    placeholder="149"
                    value={eCertPrice}
                    onChange={(e) => {
                      setECertPrice(e.target.value === '' ? '' : Number(e.target.value));
                      setError('');
                      setSuccess('');
                    }}
                  />
                </div>

                <div className={styles.discountSection}>
                  <p className={styles.discountLabel}>Discount (optional)</p>
                  <div className={styles.discountWrap}>
                    <input
                      className={styles.discountInput}
                      type="number"
                      min={0}
                      max={99}
                      placeholder="0"
                      value={eCertDiscount}
                      onChange={(e) => {
                        setECertDiscount(e.target.value === '' ? '' : Number(e.target.value));
                        setError('');
                        setSuccess('');
                      }}
                    />
                    <span className={styles.discountPct}>%</span>
                  </div>
                  {eCertFinal !== null && (
                    <p className={styles.discountPreview}>
                      User pays: <span className={styles.discountStrike}>Rs. {eCertPrice}</span>{' '}
                      <strong className={styles.discountFinal}>Rs. {eCertFinal}</strong>
                      <span className={styles.discountTag}>{eCertDiscount}% off</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Physical Certificate Common */}
              <div className={styles.priceBlock}>
                <div className={styles.priceBlockHeader}>
                  <div className={styles.priceIconSvg}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
                    </svg>
                  </div>
                  <div>
                    <p className={styles.priceLabel}>Physical Certificate Price</p>
                    <p className={styles.priceHint}>Default physical delivery fee</p>
                  </div>
                </div>

                <div className={styles.inputWrap}>
                  <span className={styles.rupeeSign}>Rs.</span>
                  <input
                    id="physicalCertPrice"
                    className={styles.priceInput}
                    type="number"
                    min={1}
                    max={9999}
                    placeholder="300"
                    value={physicalCertPrice}
                    onChange={(e) => {
                      setPhysicalCertPrice(e.target.value === '' ? '' : Number(e.target.value));
                      setError('');
                      setSuccess('');
                    }}
                  />
                </div>

                <div className={styles.discountSection}>
                  <p className={styles.discountLabel}>Discount (optional)</p>
                  <div className={styles.discountWrap}>
                    <input
                      className={styles.discountInput}
                      type="number"
                      min={0}
                      max={99}
                      placeholder="0"
                      value={physicalCertDiscount}
                      onChange={(e) => {
                        setPhysicalCertDiscount(e.target.value === '' ? '' : Number(e.target.value));
                        setError('');
                        setSuccess('');
                      }}
                    />
                    <span className={styles.discountPct}>%</span>
                  </div>
                  {physFinal !== null && (
                    <p className={styles.discountPreview}>
                      User pays: <span className={styles.discountStrike}>Rs. {physicalCertPrice}</span>{' '}
                      <strong className={styles.discountFinal}>Rs. {physFinal}</strong>
                      <span className={styles.discountTag}>{physicalCertDiscount}% off</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div className={styles.alertError}>
                <AlertCircle size={16} />
                {error}
              </div>
            )}
            {success && (
              <div className={styles.alertSuccess}>
                <CheckCircle2 size={16} />
                {success}
              </div>
            )}

            <div className={styles.actions}>
              <p className={styles.saveNote}>
                Common prices apply immediately whenever no custom rule matches.
              </p>
              <button
                className={styles.saveBtn}
                disabled={saving}
                onClick={handleSaveCommon}
              >
                {saving
                  ? <><Loader2 size={16} className={styles.btnSpinner} /> Saving...</>
                  : <><Save size={16} /> Save Common Prices</>}
              </button>
            </div>
          </div>

          {/* ── 2. COLLEGE & EMAIL CUSTOM PRICING ──────────────────────── */}
          <div className={styles.formCard}>
            <div className={styles.sectionTopRow}>
              <div>
                <h2 className={styles.sectionTitle}>College &amp; Email Custom Pricing</h2>
                <p className={styles.sectionSub}>
                  Set special certificate prices for a specific College or uploaded CSV / typed list of Student Email IDs.
                  Matching students automatically see and pay these custom prices instead of Common Prices.
                </p>
              </div>
              {!showRuleForm && (
                <button type="button" className={styles.addRuleBtn} onClick={openAddRule}>
                  <Plus size={16} />
                  Add Custom Pricing
                </button>
              )}
            </div>

            {ruleSuccess && (
              <div className={styles.alertSuccess}>
                <CheckCircle2 size={16} />
                {ruleSuccess}
              </div>
            )}
            {!showRuleForm && ruleError && (
              <div className={styles.alertError}>
                <AlertCircle size={16} />
                {ruleError}
              </div>
            )}

            {/* Inline Builder Form */}
            {showRuleForm && (
              <div className={styles.ruleBuilder}>
                <div className={styles.builderHeader}>
                  <span className={styles.builderTitle}>
                    {editingRuleId ? 'Edit Custom Pricing Rule' : 'New Custom Pricing Rule'}
                  </span>
                  <button
                    type="button"
                    className={styles.closeBuilderBtn}
                    onClick={() => {
                      setShowRuleForm(false);
                      setRuleError('');
                    }}
                    aria-label="Close form"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Step 1: Select College or Email ID */}
                <div>
                  <label className={styles.fieldLabel}>1. Select Target Type</label>
                  <div className={styles.modeToggleGrid}>
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${ruleTargetType === 'college' ? styles.modeBtnActive : ''}`}
                      onClick={() => {
                        setRuleTargetType('college');
                        setRuleError('');
                      }}
                    >
                      <span className={styles.modeIcon}><Building2 size={18} /></span>
                      <span>
                        <span className={styles.modeName}>College Name</span>
                        <span className={styles.modeHint}>Applies to all students of a college</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`${styles.modeBtn} ${ruleTargetType === 'email' ? styles.modeBtnActive : ''}`}
                      onClick={() => {
                        setRuleTargetType('email');
                        setRuleError('');
                      }}
                    >
                      <span className={styles.modeIcon}><Mail size={18} /></span>
                      <span>
                        <span className={styles.modeName}>Student Email IDs</span>
                        <span className={styles.modeHint}>Upload CSV (drag &amp; drop) or type emails</span>
                      </span>
                    </button>
                  </div>
                </div>

                {/* Step 2A: Multi-College Selection & Custom Entry */}
                {ruleTargetType === 'college' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <label className={styles.fieldLabel} htmlFor="custom-college-rule-label">
                        Rule Name / Group Label (optional)
                      </label>
                      <input
                        id="custom-college-rule-label"
                        className={styles.textInput}
                        type="text"
                        placeholder="e.g. Arunachala Engineering Group / Partner Colleges"
                        value={ruleLabel}
                        onChange={(e) => setRuleLabel(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className={styles.fieldLabel} htmlFor="custom-college-name">
                        2. Add Colleges (Click DB Colleges Below or Type Manually)
                      </label>
                      <div className={styles.collegeManualRow}>
                        <input
                          id="custom-college-name"
                          className={styles.textInput}
                          type="text"
                          placeholder="Type college name (or multiple comma-separated) and press Enter..."
                          value={collegeManualInput}
                          onChange={(e) => setCollegeManualInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddManualColleges();
                            }
                          }}
                        />
                        <button
                          type="button"
                          className={styles.addCollegeBtn}
                          disabled={!collegeManualInput.trim()}
                          onClick={handleAddManualColleges}
                        >
                          <Plus size={15} /> Add
                        </button>
                      </div>

                      {selectedColleges.length > 0 && (
                        <>
                          <div className={styles.emailSummaryRow}>
                            <span className={styles.emailCount}>
                              {selectedColleges.length} college{selectedColleges.length === 1 ? '' : 's'} selected for this rule
                            </span>
                            <button
                              type="button"
                              className={styles.clearEmailsBtn}
                              onClick={() => setSelectedColleges([])}
                            >
                              Clear selected
                            </button>
                          </div>
                          <div className={styles.emailChipsWrap}>
                            {selectedColleges.map((col) => (
                              <span key={col} className={styles.emailChip}>
                                {col}
                                <button
                                  type="button"
                                  className={styles.emailChipRemove}
                                  onClick={() => toggleCollegeSelection(col)}
                                  title={`Remove ${col}`}
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {registeredColleges.length > 0 && (
                      <div>
                        <div className={styles.collegeSearchBox} style={{ marginTop: 0 }}>
                          <Search size={15} className={styles.collegeSearchIcon} />
                          <input
                            type="text"
                            className={styles.collegeSearchInput}
                            placeholder="Search all colleges in DB (case-insensitive, e.g. a, aditya, aruna)..."
                            value={collegeSearch}
                            onChange={(e) => setCollegeSearch(e.target.value)}
                          />
                          {collegeSearch && (
                            <button
                              type="button"
                              className={styles.collegeSearchClear}
                              onClick={() => setCollegeSearch('')}
                              aria-label="Clear college search"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                        <div className={styles.collegeSugHeader}>
                          <span className={styles.collegeSugCount}>
                            Showing {collegeSuggestions.length} of {registeredColleges.length} college{registeredColleges.length === 1 ? '' : 's'} from DB
                          </span>
                          {collegeSuggestions.length > 0 && (
                            <button
                              type="button"
                              className={styles.selectAllShownBtn}
                              onClick={() => addCollegesToSelection(collegeSuggestions)}
                            >
                              + Select all {collegeSuggestions.length} shown
                            </button>
                          )}
                        </div>
                        {collegeSuggestions.length > 0 ? (
                          <div className={styles.collegeSugRow}>
                            {collegeSuggestions.map((college) => {
                              const isSelected = selectedColleges.some(
                                (c) => normalizeCollegeKey(c) === normalizeCollegeKey(college),
                              );
                              return (
                                <button
                                  key={college}
                                  type="button"
                                  className={`${styles.collegeSugChip} ${isSelected ? styles.collegeSugChipActive : ''}`}
                                  onClick={() => toggleCollegeSelection(college)}
                                >
                                  {isSelected ? '✓ ' : '+ '}{college}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className={styles.rulesEmpty} style={{ padding: '14px 16px' }}>
                            No registered college in DB matches &ldquo;{collegeSearch}&rdquo;. You can still add any college name manually above.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Step 2B: Email IDs CSV Drag & Drop + Text Input */}
                {ruleTargetType === 'email' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <label className={styles.fieldLabel} htmlFor="custom-rule-label">
                        Rule Name / Batch Label (optional)
                      </label>
                      <input
                        id="custom-rule-label"
                        className={styles.textInput}
                        type="text"
                        placeholder="e.g. Campus Workshop Batch / Special Offer Students"
                        value={ruleLabel}
                        onChange={(e) => setRuleLabel(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className={styles.fieldLabel}>
                        2. Upload CSV / Text File (Drag &amp; Drop) or Enter Email IDs
                      </label>
                      <div
                        className={`${styles.dropZone} ${isDragging ? styles.dropZoneActive : ''}`}
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          const dropped = e.dataTransfer.files?.[0];
                          if (dropped) processCsvFile(dropped);
                        }}
                      >
                        <Upload size={22} className={styles.dropZoneIcon} />
                        <span className={styles.dropZoneTitle}>
                          Drag &amp; drop student CSV here, or click to browse
                        </span>
                        <span className={styles.dropZoneHint}>
                          Supports .csv or .txt files — automatically extracts valid email addresses
                        </span>
                        {uploadedCsvInfo && <span className={styles.fileBadge}>{uploadedCsvInfo}</span>}
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.txt,text/csv,text/plain"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const selected = e.target.files?.[0];
                            if (selected) processCsvFile(selected);
                            e.target.value = '';
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={styles.fieldLabel} htmlFor="custom-email-textarea">
                        Type or Paste Student Email IDs (comma, space, or line separated)
                      </label>
                      <textarea
                        id="custom-email-textarea"
                        className={styles.emailTextarea}
                        placeholder={'student1@gmail.com\nstudent2@college.edu, student3@gmail.com'}
                        value={ruleEmailText}
                        onChange={(e) => {
                          setRuleEmailText(e.target.value);
                          setRuleError('');
                        }}
                      />
                      <div className={styles.emailSummaryRow}>
                        <span className={styles.emailCount}>
                          {parsedRuleEmails.valid.length} valid email{parsedRuleEmails.valid.length === 1 ? '' : 's'} detected
                          {parsedRuleEmails.invalidCount > 0 ? ` (${parsedRuleEmails.invalidCount} non-email token(s) ignored)` : ''}
                        </span>
                        {parsedRuleEmails.valid.length > 0 && (
                          <button
                            type="button"
                            className={styles.clearEmailsBtn}
                            onClick={() => {
                              setRuleEmailText('');
                              setUploadedCsvInfo('');
                            }}
                          >
                            Clear all emails
                          </button>
                        )}
                      </div>

                      {parsedRuleEmails.valid.length > 0 && (
                        <div className={styles.emailChipsWrap}>
                          {parsedRuleEmails.valid.slice(0, 40).map((em) => (
                            <span key={em} className={styles.emailChip}>
                              {em}
                              <button
                                type="button"
                                className={styles.emailChipRemove}
                                onClick={() => handleRemoveEmailChip(em)}
                                title={`Remove ${em}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          {parsedRuleEmails.valid.length > 40 && (
                            <span className={styles.emailChip}>+{parsedRuleEmails.valid.length - 40} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Step 3: Prices UI matching Common Prices */}
                <div>
                  <label className={styles.fieldLabel}>3. Set Custom Prices for Selected {ruleTargetType === 'college' ? 'College' : 'Emails'}</label>
                  <div className={styles.formGrid} style={{ marginBottom: 0 }}>
                    <div className={styles.priceBlock} style={{ background: 'var(--card)' }}>
                      <div className={styles.priceBlockHeader}>
                        <div className={styles.priceIconSvg}>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 12l2 2 4-4" />
                          </svg>
                        </div>
                        <div>
                          <p className={styles.priceLabel}>E-Certificate Price</p>
                          <p className={styles.priceHint}>Custom fee for this {ruleTargetType}</p>
                        </div>
                      </div>

                      <div className={styles.inputWrap}>
                        <span className={styles.rupeeSign}>Rs.</span>
                        <input
                          className={styles.priceInput}
                          type="number"
                          min={1}
                          max={9999}
                          placeholder="149"
                          value={ruleECertPrice}
                          onChange={(e) => setRuleECertPrice(e.target.value === '' ? '' : Number(e.target.value))}
                        />
                      </div>

                      <div className={styles.discountSection}>
                        <p className={styles.discountLabel}>Discount (optional)</p>
                        <div className={styles.discountWrap}>
                          <input
                            className={styles.discountInput}
                            type="number"
                            min={0}
                            max={99}
                            placeholder="0"
                            value={ruleECertDiscount}
                            onChange={(e) => setRuleECertDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                          />
                          <span className={styles.discountPct}>%</span>
                        </div>
                        {ruleECertFinal !== null && (
                          <p className={styles.discountPreview}>
                            User pays: <span className={styles.discountStrike}>Rs. {ruleECertPrice}</span>{' '}
                            <strong className={styles.discountFinal}>Rs. {ruleECertFinal}</strong>
                            <span className={styles.discountTag}>{ruleECertDiscount}% off</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className={styles.priceBlock} style={{ background: 'var(--card)' }}>
                      <div className={styles.priceBlockHeader}>
                        <div className={styles.priceIconSvg}>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
                          </svg>
                        </div>
                        <div>
                          <p className={styles.priceLabel}>Physical Certificate Price</p>
                          <p className={styles.priceHint}>Custom delivery fee for this {ruleTargetType}</p>
                        </div>
                      </div>

                      <div className={styles.inputWrap}>
                        <span className={styles.rupeeSign}>Rs.</span>
                        <input
                          className={styles.priceInput}
                          type="number"
                          min={1}
                          max={9999}
                          placeholder="149"
                          value={rulePhysPrice}
                          onChange={(e) => setRulePhysPrice(e.target.value === '' ? '' : Number(e.target.value))}
                        />
                      </div>

                      <div className={styles.discountSection}>
                        <p className={styles.discountLabel}>Discount (optional)</p>
                        <div className={styles.discountWrap}>
                          <input
                            className={styles.discountInput}
                            type="number"
                            min={0}
                            max={99}
                            placeholder="0"
                            value={rulePhysDiscount}
                            onChange={(e) => setRulePhysDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                          />
                          <span className={styles.discountPct}>%</span>
                        </div>
                        {rulePhysFinal !== null && (
                          <p className={styles.discountPreview}>
                            User pays: <span className={styles.discountStrike}>Rs. {rulePhysPrice}</span>{' '}
                            <strong className={styles.discountFinal}>Rs. {rulePhysFinal}</strong>
                            <span className={styles.discountTag}>{rulePhysDiscount}% off</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {ruleError && (
                  <div className={styles.alertError} style={{ marginBottom: 0 }}>
                    <AlertCircle size={16} />
                    {ruleError}
                  </div>
                )}

                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    disabled={ruleSaving}
                    onClick={() => {
                      setShowRuleForm(false);
                      setRuleError('');
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.saveBtn}
                    disabled={ruleSaving}
                    onClick={handleSaveRule}
                  >
                    {ruleSaving
                      ? <><Loader2 size={16} className={styles.btnSpinner} /> Saving...</>
                      : <><Save size={16} /> {editingRuleId ? 'Update Custom Pricing' : 'Save Custom Pricing'}</>}
                  </button>
                </div>
              </div>
            )}

            {/* Saved Rules List */}
            {customRules.length === 0 ? (
              <div className={styles.rulesEmpty}>
                No college-based or email-based custom pricing rules configured yet.
                All students currently see the <strong>Common Price Settings</strong> above.
              </div>
            ) : (
              <div className={styles.rulesList}>
                {customRules.map((rule) => {
                  const eFinal = rule.eCertDiscount > 0
                    ? Math.max(1, Math.round(rule.eCertPrice * (1 - rule.eCertDiscount / 100)))
                    : rule.eCertPrice;
                  const pFinal = rule.physicalCertDiscount > 0
                    ? Math.max(1, Math.round(rule.physicalCertPrice * (1 - rule.physicalCertDiscount / 100)))
                    : rule.physicalCertPrice;
                  const ruleColleges =
                    Array.isArray(rule.collegeNames) && rule.collegeNames.length > 0
                      ? rule.collegeNames
                      : rule.collegeName
                        ? [rule.collegeName]
                        : [];
                  const isExpanded = !!expandedRuleEmails[rule._id];
                  const shownEmails = isExpanded ? rule.emails : rule.emails.slice(0, 5);
                  const shownColleges = isExpanded ? ruleColleges : ruleColleges.slice(0, 5);

                  return (
                    <div key={rule._id} className={styles.ruleCard}>
                      <div className={styles.ruleCardTop}>
                        <div className={styles.ruleInfo}>
                          <div className={styles.ruleBadges}>
                            {rule.targetType === 'college' ? (
                              <span className={styles.typeBadgeCollege}>
                                <Building2 size={12} /> College Rule ({ruleColleges.length} college{ruleColleges.length === 1 ? '' : 's'})
                              </span>
                            ) : (
                              <span className={styles.typeBadgeEmail}>
                                <Mail size={12} /> Email Rule ({rule.emails.length} student{rule.emails.length === 1 ? '' : 's'})
                              </span>
                            )}
                          </div>
                          <span className={styles.ruleTitleText}>
                            {rule.targetType === 'college'
                              ? (rule.label || ruleColleges.join(', '))
                              : (rule.label || `${rule.emails.length} Student Emails`)}
                          </span>
                        </div>

                        <div className={styles.ruleActions}>
                          <button
                            type="button"
                            className={styles.iconActionBtn}
                            onClick={() => openEditRule(rule)}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className={`${styles.iconActionBtn} ${styles.deleteBtn}`}
                            onClick={() => handleDeleteRule(rule)}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </div>

                      <div className={styles.rulePriceStrip}>
                        <span className={styles.rulePricePill}>
                          <span>E-Cert:</span>
                          <span className={styles.rulePriceVal}>Rs. {eFinal}</span>
                          {rule.eCertDiscount > 0 && (
                            <span className={styles.discountTag}>
                              Rs. {rule.eCertPrice} (-{rule.eCertDiscount}%)
                            </span>
                          )}
                        </span>
                        <span className={styles.rulePricePill}>
                          <span>Physical Cert:</span>
                          <span className={styles.rulePriceVal}>Rs. {pFinal}</span>
                          {rule.physicalCertDiscount > 0 && (
                            <span className={styles.discountTag}>
                              Rs. {rule.physicalCertPrice} (-{rule.physicalCertDiscount}%)
                            </span>
                          )}
                        </span>
                      </div>

                      {rule.targetType === 'college' && ruleColleges.length > 0 && (
                        <div>
                          <div className={styles.emailChipsWrap} style={{ marginTop: 0 }}>
                            {shownColleges.map((col) => (
                              <span key={col} className={styles.emailChip}>{col}</span>
                            ))}
                          </div>
                          {ruleColleges.length > 5 && (
                            <button
                              type="button"
                              className={styles.emailToggleBtn}
                              style={{ marginTop: 6 }}
                              onClick={() =>
                                setExpandedRuleEmails((prev) => ({ ...prev, [rule._id]: !isExpanded }))
                              }
                            >
                              {isExpanded ? 'Show fewer colleges' : `Show all ${ruleColleges.length} colleges`}
                            </button>
                          )}
                        </div>
                      )}

                      {rule.targetType === 'email' && rule.emails.length > 0 && (
                        <div>
                          <div className={styles.emailChipsWrap} style={{ marginTop: 0 }}>
                            {shownEmails.map((em) => (
                              <span key={em} className={styles.emailChip}>{em}</span>
                            ))}
                          </div>
                          {rule.emails.length > 5 && (
                            <button
                              type="button"
                              className={styles.emailToggleBtn}
                              style={{ marginTop: 6 }}
                              onClick={() =>
                                setExpandedRuleEmails((prev) => ({ ...prev, [rule._id]: !isExpanded }))
                              }
                            >
                              {isExpanded ? 'Show fewer emails' : `Show all ${rule.emails.length} emails`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
