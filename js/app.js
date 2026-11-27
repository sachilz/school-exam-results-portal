/**
 * Badulla Central College — Exam Results Portal
 * Vanilla ES6+ application logic:
 * - Theme persistence (localStorage + prefers-color-scheme)
 * - Accessible mobile drawer, FAQ accordion, grading legend
 * - Form validation, input sanitization, rate-limit demo guard
 * - Mock API lookup adapter (single function to swap for real HTTPS POST API)
 * - Lightweight SVG bar chart (with gradient bars & gridlines) & domain progress rings
 * - Print/PDF transcript support & privacy-safe link sharing
 */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    THEME: 'bcc_portal_theme',
    LAST_EXAM: 'bcc_last_exam',
    LAST_YEAR: 'bcc_last_year'
  };

  // Client-side demo rate limit: max 12 searches per 60 seconds.
  // NOTE: Authoritative rate limiting & CAPTCHA token verification MUST run server-side.
  const RATE_LIMIT_MAX = 12;
  const RATE_LIMIT_WINDOW_MS = 60 * 1000;
  const searchTimestamps = [];

  const GRADE_BANDS = [
    { min: 75, grade: 'A', gpa: 4.0, label: 'Distinction', tone: 'pass' },
    { min: 65, grade: 'B', gpa: 3.3, label: 'Credit', tone: 'pass' },
    { min: 50, grade: 'C', gpa: 2.5, label: 'Merit', tone: 'info' },
    { min: 40, grade: 'S', gpa: 1.7, label: 'Pass', tone: 'warn' },
    { min: 0, grade: 'W', gpa: 0.0, label: 'Support', tone: 'fail' }
  ];

  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let portalDataCache = null;
  let verifyMode = 'dob'; // 'dob' | 'pin'

  // =========================================================================
  // Security & Formatting Utilities
  // =========================================================================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeIndexNumber(raw) {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
  }

  function getGradeInfo(marks) {
    return GRADE_BANDS.find((band) => marks >= band.min) || GRADE_BANDS[GRADE_BANDS.length - 1];
  }

  function getStatusIconSvg(tone) {
    if (tone === 'pass') {
      return '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
    }
    if (tone === 'warn') {
      return '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/></svg>';
    }
    if (tone === 'fail') {
      return '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>';
    }
    return '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  }

  function showToast(message, duration = 4000) {
    const region = document.getElementById('toast-region');
    if (!region) return;

    const toast = document.createElement('div');
    toast.className =
      'pointer-events-auto mt-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-sm font-medium shadow-xl border border-slate-700 flex items-center gap-2.5';
    toast.innerHTML =
      '<svg class="h-4 w-4 text-teal-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' +
      `<span>${escapeHtml(message)}</span>`;

    region.innerHTML = '';
    region.appendChild(toast);

    window.setTimeout(() => {
      if (toast.parentNode === region) {
        region.removeChild(toast);
      }
    }, duration);
  }

  // =========================================================================
  // Theme Management (Light / Dark Mode)
  // =========================================================================
  function initTheme() {
    const toggleBtn = document.getElementById('theme-toggle');
    const sunIcon = document.getElementById('icon-sun');
    const moonIcon = document.getElementById('icon-moon');

    const syncUI = (isDark) => {
      document.documentElement.classList.toggle('dark', isDark);
      if (sunIcon && moonIcon) {
        sunIcon.classList.toggle('hidden', !isDark);
        moonIcon.classList.toggle('hidden', isDark);
      }
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-pressed', String(isDark));
        toggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      }
    };

    syncUI(document.documentElement.classList.contains('dark'));

    toggleBtn?.addEventListener('click', () => {
      const nextDark = !document.documentElement.classList.contains('dark');
      syncUI(nextDark);
      try {
        localStorage.setItem(STORAGE_KEYS.THEME, nextDark ? 'dark' : 'light');
      } catch (e) {
        /* ignore storage errors in restricted browsing modes */
      }
    });
  }

  // =========================================================================
  // Mobile Navigation Drawer
  // =========================================================================
  function initMobileDrawer() {
    const openBtn = document.getElementById('mobile-menu-open');
    const closeBtn = document.getElementById('mobile-menu-close');
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    const navLinks = document.querySelectorAll('.mobile-nav-link');

    if (!openBtn || !drawer || !backdrop) return;

    const setOpen = (isOpen) => {
      drawer.classList.toggle('translate-x-full', !isOpen);
      backdrop.classList.toggle('hidden', !isOpen);
      drawer.setAttribute('aria-hidden', String(!isOpen));
      openBtn.setAttribute('aria-expanded', String(isOpen));
      document.body.style.overflow = isOpen ? 'hidden' : '';

      if (isOpen) {
        closeBtn?.focus();
      } else {
        openBtn.focus();
      }
    };

    openBtn.addEventListener('click', () => setOpen(true));
    closeBtn?.addEventListener('click', () => setOpen(false));
    backdrop.addEventListener('click', () => setOpen(false));
    navLinks.forEach((link) => link.addEventListener('click', () => setOpen(false)));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.getAttribute('aria-hidden') === 'false') {
        setOpen(false);
      }
    });
  }

  // =========================================================================
  // Accessible Accordions (FAQ + Collapsible Grading Scale)
  // =========================================================================
  function initAccordions() {
    const triggers = Array.from(document.querySelectorAll('.faq-trigger'));

    triggers.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        const panelId = btn.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        const icon = btn.querySelector('.faq-icon');
        const item = btn.closest('.faq-item');

        btn.setAttribute('aria-expanded', String(!expanded));
        if (item) item.setAttribute('data-open', String(!expanded));
        if (panel) panel.classList.toggle('hidden', expanded);
        if (icon) icon.classList.toggle('rotate-180', !expanded);
      });

      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          triggers[(idx + 1) % triggers.length]?.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          triggers[(idx - 1 + triggers.length) % triggers.length]?.focus();
        }
      });
    });

    const gradingToggle = document.getElementById('grading-toggle');
    const gradingPanel = document.getElementById('grading-panel');
    const gradingChevron = document.getElementById('grading-chevron');

    gradingToggle?.addEventListener('click', () => {
      const expanded = gradingToggle.getAttribute('aria-expanded') === 'true';
      gradingToggle.setAttribute('aria-expanded', String(!expanded));
      gradingPanel?.classList.toggle('hidden', expanded);
      gradingChevron?.classList.toggle('rotate-180', !expanded);
    });
  }

  // =========================================================================
  // Verification Toggle (DOB vs 4-Digit PIN) & Exam/Year Persistence
  // =========================================================================
  function initFormControls() {
    const dobBtn = document.getElementById('verify-mode-dob');
    const pinBtn = document.getElementById('verify-mode-pin');
    const dobWrap = document.getElementById('verify-dob-wrap');
    const pinWrap = document.getElementById('verify-pin-wrap');
    const dobInput = document.getElementById('student-dob');
    const pinInput = document.getElementById('student-pin');

    const setMode = (mode) => {
      verifyMode = mode;
      const isDob = mode === 'dob';
      dobWrap?.classList.toggle('hidden', !isDob);
      pinWrap?.classList.toggle('hidden', isDob);
      dobBtn?.setAttribute('aria-pressed', String(isDob));
      pinBtn?.setAttribute('aria-pressed', String(!isDob));

      if (dobBtn && pinBtn) {
        dobBtn.className = isDob
          ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--color-primary)] text-white transition-colors'
          : 'px-3 py-1.5 text-xs font-semibold rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors';
        pinBtn.className = !isDob
          ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--color-primary)] text-white transition-colors'
          : 'px-3 py-1.5 text-xs font-semibold rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors';
      }

      if (isDob && pinInput) pinInput.value = '';
      if (!isDob && dobInput) dobInput.value = '';
      clearValidationErrors();
    };

    dobBtn?.addEventListener('click', () => setMode('dob'));
    pinBtn?.addEventListener('click', () => setMode('pin'));

    // Restore last selected Exam & Year (or safe URL query context, never PII)
    const examSelect = document.getElementById('exam-type');
    const yearSelect = document.getElementById('academic-year');
    const params = new URLSearchParams(window.location.search);

    try {
      const urlExam = params.get('exam');
      const urlYear = params.get('year');
      const savedExam = urlExam || localStorage.getItem(STORAGE_KEYS.LAST_EXAM);
      const savedYear = urlYear || localStorage.getItem(STORAGE_KEYS.LAST_YEAR);

      if (savedExam && examSelect?.querySelector(`option[value="${CSS.escape(savedExam)}"]`)) {
        examSelect.value = savedExam;
      }
      if (savedYear && yearSelect?.querySelector(`option[value="${CSS.escape(savedYear)}"]`)) {
        yearSelect.value = savedYear;
      }
    } catch (e) {
      /* ignore localStorage access failures */
    }
  }

  // =========================================================================
  // Data Loader & Mock API Lookup Adapter
  // =========================================================================
  async function loadPortalData() {
    if (portalDataCache) return portalDataCache;
    const response = await fetch('data/results.json', { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error('Unable to reach examination results service.');
    }
    portalDataCache = await response.json();
    return portalDataCache;
  }

  /**
   * Mock lookup service.
   * To integrate a real backend, replace this function with an HTTPS POST call to /api/results/lookup.
   */
  async function lookupStudentResult({ examType, academicYear, indexNumber, dob, pin }) {
    const data = await loadPortalData();

    const pubInfo = data.examPublications?.[academicYear]?.[examType];
    if (!pubInfo || !pubInfo.published) {
      return {
        status: 'not_published',
        examLabel: pubInfo?.label || examType,
        academicYear,
        expectedReleaseDate: pubInfo?.expectedReleaseDate || 'To be announced',
        note: pubInfo?.note || 'Results for this examination window have not been released yet.'
      };
    }

    const student = (data.students || []).find(
      (s) => s.indexNumber.toUpperCase() === indexNumber
    );

    if (!student) {
      return { status: 'not_found' };
    }

    if (dob && student.dob !== dob) {
      return { status: 'verification_failed' };
    }
    if (pin && student.pin !== pin) {
      return { status: 'verification_failed' };
    }

    const examKey = `${academicYear}|${examType}`;
    const examRecord = student.exams?.[examKey];
    if (!examRecord) {
      return { status: 'not_found' };
    }

    const previousExam = examRecord.previousExamKey
      ? student.exams?.[examRecord.previousExamKey] || null
      : null;

    return {
      status: 'ok',
      student: {
        indexNumber: student.indexNumber,
        name: student.name,
        className: student.class,
        attendance: student.attendance
      },
      exam: examRecord,
      previousExam
    };
  }

  // =========================================================================
  // Static Section Rendering (Grading Scale, Announcements, Calendar)
  // =========================================================================
  function renderStaticPortalSections(data) {
    // 1. Grading Legend
    const gradingGrid = document.getElementById('grading-grid');
    if (gradingGrid && Array.isArray(data.gradingScale)) {
      gradingGrid.innerHTML = data.gradingScale
        .map(
          (g) => `
          <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-heading text-lg font-extrabold text-[var(--text-primary)]">Grade ${escapeHtml(g.grade)}</span>
              <span class="status-badge status-${escapeHtml(g.tone)}">${escapeHtml(g.label)}</span>
            </div>
            <p class="mt-1.5 text-xs font-semibold text-[var(--text-primary)]">Marks: ${escapeHtml(g.range)} · GPA ${escapeHtml(g.gpa)}</p>
            <p class="mt-1 text-xs text-[var(--text-muted)]">${escapeHtml(g.description)}</p>
          </div>`
        )
        .join('');
    }

    // 2. Announcements Strip (with semantic top accent bar & interactive lift)
    const annGrid = document.getElementById('announcements-grid');
    if (annGrid && Array.isArray(data.announcements)) {
      const topAccentMap = {
        pass: 'border-t-4 border-t-emerald-500',
        warn: 'border-t-4 border-t-amber-500',
        info: 'border-t-4 border-t-indigo-500'
      };
      annGrid.innerHTML = data.announcements
        .map(
          (a) => `
          <article class="surface-card surface-card-interactive ${topAccentMap[a.tone] || ''} p-5 flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center justify-between gap-2 mb-3">
                <span class="status-badge status-${escapeHtml(a.tone)}">
                  ${getStatusIconSvg(a.tone)}
                  <span>${escapeHtml(a.badge)}</span>
                </span>
                <span class="text-xs font-medium text-[var(--text-muted)]">${escapeHtml(a.date)}</span>
              </div>
              <h3 class="font-heading text-base font-bold text-[var(--text-primary)]">${escapeHtml(a.title)}</h3>
              <p class="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">${escapeHtml(a.detail)}</p>
            </div>
          </article>`
        )
        .join('');
    }

    // 3. Exam Calendar Timeline
    const timeline = document.getElementById('calendar-timeline');
    if (timeline && Array.isArray(data.calendar)) {
      timeline.innerHTML = data.calendar
        .map(
          (item) => `
          <li class="relative">
            <span class="absolute -left-[33px] sm:-left-[41px] top-1.5 flex h-4 w-4 rounded-full border-2 border-[var(--color-primary)] bg-[var(--bg-surface)] ring-4 ring-[var(--color-primary-soft)]" aria-hidden="true"></span>
            <div class="surface-card surface-card-interactive p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">${escapeHtml(item.date)}</p>
                <h3 class="font-heading text-base font-bold text-[var(--text-primary)] mt-0.5">${escapeHtml(item.title)}</h3>
                <p class="text-sm text-[var(--text-secondary)] mt-1">${escapeHtml(item.description)}</p>
              </div>
              <span class="status-badge status-${escapeHtml(item.tone)} self-start sm:self-center shrink-0">
                ${getStatusIconSvg(item.tone)}
                <span>${escapeHtml(item.status)}</span>
              </span>
            </div>
          </li>`
        )
        .join('');
    }
  }

  // =========================================================================
  // Validation & Rate-Limit Checks
  // =========================================================================
  function clearValidationErrors() {
    const indexInput = document.getElementById('index-number');
    const indexError = document.getElementById('index-error');
    const verifyError = document.getElementById('verify-error');
    const globalError = document.getElementById('form-global-error');

    indexInput?.removeAttribute('aria-invalid');
    indexError?.classList.add('hidden');
    verifyError?.classList.add('hidden');
    globalError?.classList.add('hidden');
  }

  function validateForm() {
    clearValidationErrors();

    const examType = document.getElementById('exam-type')?.value || '';
    const academicYear = document.getElementById('academic-year')?.value || '';
    const indexInput = document.getElementById('index-number');
    const indexError = document.getElementById('index-error');
    const verifyError = document.getElementById('verify-error');
    const globalError = document.getElementById('form-global-error');
    const humanVerify = document.getElementById('human-verify');
    const dobInput = document.getElementById('student-dob');
    const pinInput = document.getElementById('student-pin');

    const indexNumber = sanitizeIndexNumber(indexInput?.value);
    if (indexInput) indexInput.value = indexNumber;

    let valid = true;

    if (!indexNumber) {
      indexInput?.setAttribute('aria-invalid', 'true');
      if (indexError) {
        indexError.textContent = 'Please enter your Student ID / Index Number (e.g., BCC-2026-1042).';
        indexError.classList.remove('hidden');
      }
      indexInput?.focus();
      valid = false;
    } else if (!/^[A-Z]{2,5}-\d{4}-\d{3,5}$/.test(indexNumber)) {
      indexInput?.setAttribute('aria-invalid', 'true');
      if (indexError) {
        indexError.textContent = 'Index number should follow the format BCC-2026-1042 (letters, year, and digits).';
        indexError.classList.remove('hidden');
      }
      indexInput?.focus();
      valid = false;
    }

    const dob = verifyMode === 'dob' ? (dobInput?.value || '').trim() : '';
    const pin = verifyMode === 'pin' ? (pinInput?.value || '').trim() : '';

    if (verifyMode === 'pin' && pin && !/^\d{4}$/.test(pin)) {
      if (verifyError) {
        verifyError.textContent = 'Verification PIN must be exactly 4 digits.';
        verifyError.classList.remove('hidden');
      }
      if (valid) pinInput?.focus();
      valid = false;
    }

    if (humanVerify && !humanVerify.checked) {
      if (globalError) {
        globalError.textContent = 'Please tick the authorization confirmation checkbox before searching.';
        globalError.classList.remove('hidden');
      }
      valid = false;
    }

    const now = Date.now();
    while (searchTimestamps.length && now - searchTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
      searchTimestamps.shift();
    }
    if (searchTimestamps.length >= RATE_LIMIT_MAX) {
      if (globalError) {
        globalError.textContent = 'Too many lookups in a short time. Please wait a few seconds before trying again.';
        globalError.classList.remove('hidden');
      }
      valid = false;
    }

    if (!valid) return null;
    searchTimestamps.push(now);

    return { examType, academicYear, indexNumber, dob, pin };
  }

  // =========================================================================
  // Animated Count-Up Helper (Respects prefers-reduced-motion)
  // =========================================================================
  function animateNumber(el, targetValue, decimals, suffix = '') {
    if (!el) return;
    if (prefersReducedMotion()) {
      el.textContent = `${targetValue.toFixed(decimals)}${suffix}`;
      return;
    }

    const duration = 520;
    const start = performance.now();

    function frame(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = targetValue * eased;
      el.textContent = `${current.toFixed(decimals)}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = `${targetValue.toFixed(decimals)}${suffix}`;
      }
    }

    requestAnimationFrame(frame);
  }

  // =========================================================================
  // Lightweight SVG Charts (Zero External Chart Dependencies)
  // =========================================================================
  function renderBarChart(subjects) {
    const container = document.getElementById('subject-bar-chart');
    if (!container) return;

    const width = 620;
    const rowHeight = 40;
    const padTop = 18;
    const padBottom = 30;
    const labelWidth = 152;
    const rightPad = 48;
    const barAreaWidth = width - labelWidth - rightPad;
    const height = padTop + subjects.length * rowHeight + padBottom;
    const passX = labelWidth + barAreaWidth * 0.4;

    const gridLines = [25, 50, 75, 100]
      .map((pct) => {
        const x = labelWidth + (pct / 100) * barAreaWidth;
        return `
          <line x1="${x}" y1="${padTop - 4}" x2="${x}" y2="${height - padBottom + 2}" stroke="var(--border-subtle)" stroke-width="1" />
          <text x="${x}" y="${height - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="Inter, sans-serif">${pct}%</text>`;
      })
      .join('');

    const barsSvg = subjects
      .map((sub, i) => {
        const y = padTop + i * rowHeight;
        const pct = Math.max(0, Math.min(100, (sub.marks / sub.maxMarks) * 100));
        const barW = (pct / 100) * barAreaWidth;
        const fill =
          sub.marks >= 75
            ? 'url(#bccGradA)'
            : sub.marks >= 50
              ? 'url(#bccGradB)'
              : sub.marks >= 40
                ? 'url(#bccGradWarn)'
                : 'url(#bccGradFail)';
        const shortName = sub.name.length > 18 ? `${sub.name.slice(0, 17)}…` : sub.name;

        return `
          <g>
            <text x="${labelWidth - 10}" y="${y + 20}" text-anchor="end" fill="var(--text-secondary)" font-size="12" font-weight="600" font-family="Inter, sans-serif">
              ${escapeHtml(shortName)}
            </text>
            <rect x="${labelWidth}" y="${y + 6}" width="${barAreaWidth}" height="20" rx="8" fill="var(--bg-surface-muted)" />
            <rect x="${labelWidth}" y="${y + 6}" width="${barW.toFixed(1)}" height="20" rx="8" fill="${fill}" />
            <text x="${labelWidth + barAreaWidth + 8}" y="${y + 20}" fill="var(--text-primary)" font-size="12" font-weight="700" font-family="Inter, sans-serif">
              ${sub.marks}%
            </text>
          </g>`;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" class="w-full h-auto" role="img" aria-label="Bar chart of subject marks out of 100 with 40% pass line">
        <title>Subject Marks Distribution</title>
        <defs>
          <linearGradient id="bccGradA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#3730A3" />
            <stop offset="100%" stop-color="#6366F1" />
          </linearGradient>
          <linearGradient id="bccGradB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0D9488" />
            <stop offset="100%" stop-color="#2DD4BF" />
          </linearGradient>
          <linearGradient id="bccGradWarn" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#D97706" />
            <stop offset="100%" stop-color="#FBBF24" />
          </linearGradient>
          <linearGradient id="bccGradFail" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#B91C1C" />
            <stop offset="100%" stop-color="#F87171" />
          </linearGradient>
        </defs>
        ${gridLines}
        ${barsSvg}
        <line x1="${passX}" y1="${padTop - 4}" x2="${passX}" y2="${height - padBottom + 6}" stroke="#d97706" stroke-width="1.75" stroke-dasharray="4 4" />
        <text x="${passX}" y="${padTop - 7}" text-anchor="middle" fill="#d97706" font-size="10" font-weight="700" font-family="Inter, sans-serif">
          40% Pass
        </text>
      </svg>`;
  }

  function renderDomainRings(subjects) {
    const grid = document.getElementById('domain-rings-grid');
    if (!grid) return;

    const groups = {};
    subjects.forEach((s) => {
      const domain = s.domain || 'Core';
      if (!groups[domain]) groups[domain] = [];
      groups[domain].push((s.marks / s.maxMarks) * 100);
    });

    const radius = 32;
    const circumference = 2 * Math.PI * radius;

    grid.innerHTML = Object.entries(groups)
      .map(([domain, scores]) => {
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        const offset = circumference - (avg / 100) * circumference;
        const strokeColor =
          avg >= 75
            ? 'var(--color-primary)'
            : avg >= 50
              ? 'var(--color-accent)'
              : avg >= 40
                ? '#d97706'
                : '#dc2626';
        const tag = avg >= 75 ? 'Strength' : avg >= 50 ? 'On Track' : 'Focus Area';

        return `
          <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 flex flex-col items-center text-center">
            <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label="${escapeHtml(domain)} average ${avg.toFixed(0)} percent">
              <circle cx="42" cy="42" r="${radius}" fill="none" stroke="var(--border-strong)" stroke-width="7" />
              <circle
                cx="42" cy="42" r="${radius}" fill="none"
                stroke="${strokeColor}" stroke-width="7" stroke-linecap="round"
                stroke-dasharray="${circumference.toFixed(2)}"
                stroke-dashoffset="${offset.toFixed(2)}"
                transform="rotate(-90 42 42)"
              />
              <text x="42" y="46" text-anchor="middle" fill="var(--text-primary)" font-size="15" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">
                ${Math.round(avg)}%
              </text>
            </svg>
            <p class="mt-2 font-heading text-sm font-bold text-[var(--text-primary)]">${escapeHtml(domain)}</p>
            <p class="text-xs text-[var(--text-muted)]">${escapeHtml(tag)}</p>
          </div>`;
      })
      .join('');
  }

  // =========================================================================
  // Render Results & Friendly Empty/Not-Published States
  // =========================================================================
  function showStateCard({ type, title, message, metaText }) {
    const stateCard = document.getElementById('results-state-card');
    const content = document.getElementById('results-content');
    const skeleton = document.getElementById('results-skeleton');
    const illus = document.getElementById('state-illustration');
    const titleEl = document.getElementById('state-title');
    const msgEl = document.getElementById('state-message');
    const metaEl = document.getElementById('state-meta');

    skeleton?.classList.add('hidden');
    content?.classList.add('hidden');
    stateCard?.classList.remove('hidden');

    if (illus) {
      illus.innerHTML =
        type === 'not_published'
          ? '<svg class="h-12 w-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M12 14v3l2 1"/></svg>'
          : '<svg class="h-12 w-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/></svg>';
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;

    if (metaEl) {
      if (metaText) {
        metaEl.textContent = metaText;
        metaEl.classList.remove('hidden');
      } else {
        metaEl.classList.add('hidden');
      }
    }
  }

  function renderTranscript(result) {
    const { student, exam, previousExam } = result;

    document.getElementById('results-skeleton')?.classList.add('hidden');
    document.getElementById('results-state-card')?.classList.add('hidden');
    document.getElementById('results-content')?.classList.remove('hidden');

    const subjects = exam.subjects || [];
    const totalMarks = subjects.reduce((sum, s) => sum + s.marks, 0);
    const totalMax = subjects.reduce((sum, s) => sum + s.maxMarks, 0);
    const average = totalMax > 0 ? (totalMarks / totalMax) * 100 : 0;

    const gpaSum = subjects.reduce((sum, s) => sum + getGradeInfo(s.marks).gpa, 0);
    const gpa = subjects.length > 0 ? gpaSum / subjects.length : 0;
    const overallGrade = getGradeInfo(average);

    const prevMap = {};
    let prevAverage = null;
    if (previousExam && Array.isArray(previousExam.subjects)) {
      const pTotal = previousExam.subjects.reduce((sum, s) => sum + s.marks, 0);
      const pMax = previousExam.subjects.reduce((sum, s) => sum + s.maxMarks, 0);
      prevAverage = pMax > 0 ? (pTotal / pMax) * 100 : null;
      previousExam.subjects.forEach((s) => {
        prevMap[s.name] = s.marks;
      });
    }

    const printTs = document.getElementById('print-timestamp');
    if (printTs) {
      printTs.textContent = `Generated: ${new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })}`;
    }

    const initials = student.name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    document.getElementById('results-subtitle').textContent = `Badulla Central College · ${exam.examLabel} · Academic Year ${exam.year}`;
    document.getElementById('profile-avatar').textContent = initials;
    document.getElementById('profile-name').textContent = student.name;
    document.getElementById('profile-index').textContent = student.indexNumber;
    document.getElementById('profile-class').textContent = student.className;
    document.getElementById('profile-exam').textContent = `${exam.examLabel} (${exam.year})`;
    document.getElementById('profile-attendance').textContent = student.attendance;
    document.getElementById('profile-published').textContent = exam.publishedDate;

    const profilePill = document.getElementById('profile-status-pill');
    profilePill.className = `status-badge status-${exam.statusTone}`;
    profilePill.innerHTML = `${getStatusIconSvg(exam.statusTone)}<span>${escapeHtml(exam.status)}</span>`;

    // 5 Summary KPI Tiles
    document.getElementById('kpi-total').textContent = `${totalMarks} / ${totalMax}`;
    document.getElementById('kpi-total-sub').textContent = `${subjects.length} subjects assessed`;

    animateNumber(document.getElementById('kpi-average'), average, 1, '%');
    const avgTrendEl = document.getElementById('kpi-average-trend');
    if (prevAverage !== null) {
      const diff = average - prevAverage;
      const arrow = diff >= 0 ? '▲' : '▼';
      avgTrendEl.textContent = `${arrow} ${diff >= 0 ? '+' : ''}${diff.toFixed(1)}% vs ${previousExam.examLabel}`;
      avgTrendEl.className = `mt-1 text-xs font-semibold ${diff >= 0 ? 'text-[var(--status-pass-text)]' : 'text-[var(--status-warn-text)]'
        }`;
    } else {
      avgTrendEl.textContent = 'Baseline term record';
      avgTrendEl.className = 'mt-1 text-xs text-[var(--text-muted)]';
    }

    animateNumber(document.getElementById('kpi-gpa'), gpa, 2, '');
    document.getElementById('kpi-gpa-sub').textContent = `Overall Band: ${overallGrade.grade} (${overallGrade.label})`;

    document.getElementById('kpi-rank').textContent = exam.classRank;
    document.getElementById('kpi-rank-sub').textContent = student.className;

    const kpiStatusBadge = document.getElementById('kpi-status-badge');
    kpiStatusBadge.className = `status-badge status-${exam.statusTone}`;
    kpiStatusBadge.innerHTML = `${getStatusIconSvg(exam.statusTone)}<span>${escapeHtml(exam.status)}</span>`;

    const failedCount = subjects.filter((s) => s.marks < 40).length;
    document.getElementById('kpi-status-note').textContent =
      failedCount === 0
        ? 'All subjects met pass standard'
        : `${failedCount} subject${failedCount > 1 ? 's' : ''} scheduled for study clinic`;

    // Previous Exam Comparison Strip
    const compBanner = document.getElementById('comparison-banner');
    const compIcon = document.getElementById('comparison-icon');
    const compSummary = document.getElementById('comparison-summary');
    const compChips = document.getElementById('comparison-chips');

    if (previousExam && prevAverage !== null) {
      const diff = average - prevAverage;
      const improved = diff >= 0;
      compBanner.classList.remove('hidden');
      compIcon.className = `flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${improved ? 'bg-[var(--status-pass-bg)] text-[var(--status-pass-text)]' : 'bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]'
        }`;
      compIcon.innerHTML = improved
        ? '<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg>'
        : '<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/></svg>';

      compSummary.textContent = improved
        ? `Overall average rose by +${diff.toFixed(1)}% compared to ${previousExam.examLabel} (${prevAverage.toFixed(1)}%).`
        : `Overall average changed by ${diff.toFixed(1)}% compared to ${previousExam.examLabel} (${prevAverage.toFixed(1)}%).`;

      const deltas = subjects
        .filter((s) => typeof prevMap[s.name] === 'number')
        .map((s) => ({ name: s.name, delta: s.marks - prevMap[s.name] }))
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, 3);

      compChips.innerHTML = deltas
        .map((d) => {
          const tone = d.delta > 0 ? 'pass' : d.delta < 0 ? 'warn' : 'info';
          const symbol = d.delta > 0 ? '▲ +' : d.delta < 0 ? '▼ ' : '• ';
          return `<span class="status-badge status-${tone}">${escapeHtml(d.name)}: ${symbol}${d.delta}</span>`;
        })
        .join('');
    } else {
      compBanner.classList.add('hidden');
    }

    // Subject Table with Inline Mini Progress Bar (Stacked Cards below 640px)
    const tbody = document.getElementById('subject-table-body');
    tbody.innerHTML = subjects
      .map((s) => {
        const band = getGradeInfo(s.marks);
        const pct = Math.max(0, Math.min(100, (s.marks / s.maxMarks) * 100));
        const barColor =
          s.marks >= 75
            ? 'var(--color-primary)'
            : s.marks >= 50
              ? 'var(--color-accent)'
              : s.marks >= 40
                ? '#d97706'
                : '#dc2626';

        const prevMark = prevMap[s.name];
        let trendHtml = '<span class="text-xs text-[var(--text-muted)]">—</span>';
        if (typeof prevMark === 'number') {
          const d = s.marks - prevMark;
          if (d > 0) {
            trendHtml = `<span class="status-badge status-pass">▲ +${d}</span>`;
          } else if (d < 0) {
            trendHtml = `<span class="status-badge status-warn">▼ ${d}</span>`;
          } else {
            trendHtml = '<span class="status-badge status-info">= 0</span>';
          }
        }

        return `
          <tr>
            <td class="subject-cell font-semibold text-[var(--text-primary)]" data-label="Subject">
              ${escapeHtml(s.name)}
            </td>
            <td data-label="Marks">
              <div class="flex items-center justify-end sm:justify-start gap-2.5">
                <span>
                  <span class="font-heading font-bold text-[var(--text-primary)]">${s.marks}</span>
                  <span class="text-xs text-[var(--text-muted)]">/ ${s.maxMarks}</span>
                </span>
                <div class="mark-bar-track" aria-hidden="true">
                  <div class="mark-bar-fill" style="width: ${pct}%; background-color: ${barColor};"></div>
                </div>
              </div>
            </td>
            <td data-label="Grade">
              <span class="status-badge status-${band.tone}">
                ${getStatusIconSvg(band.tone)}
                <span>${escapeHtml(s.grade)} · ${escapeHtml(band.label)}</span>
              </span>
            </td>
            <td data-label="Trend">${trendHtml}</td>
            <td data-label="Remarks" class="text-sm text-[var(--text-secondary)]">${escapeHtml(s.remark)}</td>
          </tr>`;
      })
      .join('');

    renderBarChart(subjects);
    renderDomainRings(subjects);

    document.getElementById('teacher-remark-text').textContent = exam.teacherRemark;
    document.getElementById('principal-remark-text').textContent = exam.principalRemark;

    const nextStepsEl = document.getElementById('support-next-steps');
    if (failedCount > 0 || exam.statusTone === 'fail' || exam.statusTone === 'warn') {
      nextStepsEl.innerHTML =
        '<strong>Recommended Next Steps:</strong> Book a 15-minute Parent–Teacher Progress Consultation on <strong>08 Dec 2026</strong> and join the free subject Booster Clinic (Mon &amp; Wed, 2:30 PM, Block B Room 12).';
      nextStepsEl.classList.remove('hidden');
    } else {
      nextStepsEl.classList.add('hidden');
    }
  }

  // =========================================================================
  // Form Submission & Result Actions
  // =========================================================================
  function initSearchAndActions() {
    const form = document.getElementById('result-search-form');
    const submitBtn = document.getElementById('submit-btn');
    const submitSpinner = document.getElementById('submit-spinner');
    const submitIcon = document.getElementById('submit-icon');
    const submitLabel = document.getElementById('submit-label');
    const resultsSection = document.getElementById('results-section');
    const skeleton = document.getElementById('results-skeleton');
    const stateCard = document.getElementById('results-state-card');
    const resultsContent = document.getElementById('results-content');

    const setLoading = (isLoading) => {
      if (submitBtn) submitBtn.disabled = isLoading;
      submitSpinner?.classList.toggle('hidden', !isLoading);
      submitIcon?.classList.toggle('hidden', isLoading);
      if (submitLabel) submitLabel.textContent = isLoading ? 'Searching Records…' : 'View Results';
    };

    const focusSearchInput = () => {
      const card = document.getElementById('search-card');
      const indexInput = document.getElementById('index-number');
      card?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      window.setTimeout(() => indexInput?.focus(), prefersReducedMotion() ? 0 : 280);
    };

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = validateForm();
      if (!payload) return;

      try {
        localStorage.setItem(STORAGE_KEYS.LAST_EXAM, payload.examType);
        localStorage.setItem(STORAGE_KEYS.LAST_YEAR, payload.academicYear);
      } catch (err) {
        /* ignore storage failure */
      }

      setLoading(true);
      resultsSection?.classList.remove('hidden');
      skeleton?.classList.remove('hidden');
      stateCard?.classList.add('hidden');
      resultsContent?.classList.add('hidden');

      resultsSection?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start'
      });

      try {
        const minWait = prefersReducedMotion() ? 0 : 380;
        const [lookup] = await Promise.all([
          lookupStudentResult(payload),
          new Promise((resolve) => window.setTimeout(resolve, minWait))
        ]);

        if (lookup.status === 'not_published') {
          showStateCard({
            type: 'not_published',
            title: 'Results Not Published Yet',
            message: `${lookup.examLabel} (${lookup.academicYear}) results are not available online yet. ${lookup.note}`,
            metaText: `Expected Release: ${lookup.expectedReleaseDate}`
          });
        } else if (lookup.status === 'not_found' || lookup.status === 'verification_failed') {
          showStateCard({
            type: 'not_found',
            title: 'No Matching Result Found',
            message:
              'We could not match that Index Number and verification details for the selected examination. Please check your Admission Card (e.g., BCC-2026-1042) or leave optional verification blank if unsure.',
            metaText: 'Need help? Call Examinations Office: +94 55 222 4810'
          });
        } else {
          renderTranscript(lookup);
        }
      } catch (err) {
        showStateCard({
          type: 'error',
          title: 'Service Temporarily Unavailable',
          message: 'We had trouble loading the examination service. Please check your connection and try again.',
          metaText: 'Examinations Helpline: +94 55 222 4810'
        });
      } finally {
        setLoading(false);
      }
    });

    document.getElementById('index-number')?.addEventListener('input', clearValidationErrors);
    document.getElementById('student-dob')?.addEventListener('change', clearValidationErrors);
    document.getElementById('student-pin')?.addEventListener('input', clearValidationErrors);

    document.getElementById('state-retry-btn')?.addEventListener('click', focusSearchInput);
    document.getElementById('btn-search-another')?.addEventListener('click', focusSearchInput);

    document.getElementById('btn-print')?.addEventListener('click', () => {
      window.print();
    });

    document.getElementById('btn-download-pdf')?.addEventListener('click', () => {
      showToast('In the print dialog, choose "Save as PDF" as your destination.');
      window.setTimeout(() => window.print(), 250);
    });

    document.getElementById('btn-share')?.addEventListener('click', async () => {
      const exam = document.getElementById('exam-type')?.value || 'term-2';
      const year = document.getElementById('academic-year')?.value || '2026';
      const shareUrl = `${window.location.origin}${window.location.pathname}?exam=${encodeURIComponent(exam)}&year=${encodeURIComponent(year)}`;

      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const temp = document.createElement('input');
          temp.value = shareUrl;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          document.body.removeChild(temp);
        }
        showToast('Portal link copied (personal ID omitted for privacy).');
      } catch (err) {
        showToast('Copy this link from your browser address bar to share safely.');
      }
    });
  }

  // =========================================================================
  // Scroll Reveal Observer
  // =========================================================================
  function initScrollReveal() {
    const targets = document.querySelectorAll('.reveal-on-scroll');
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );

    targets.forEach((el) => observer.observe(el));
  }

  // =========================================================================
  // Bootstrap
  // =========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    initMobileDrawer();
    initAccordions();
    initFormControls();
    initSearchAndActions();
    initScrollReveal();

    try {
      const data = await loadPortalData();
      renderStaticPortalSections(data);
    } catch (e) {
      /* Static HTML sections still render cleanly if JSON fetch fails offline */
    }
  });
})();
