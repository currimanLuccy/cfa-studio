/* ==========================================================================
   CFA Level I Studio V2 — English-Base Learning Hub, Inline Chinese Term
   Annotator, SQLite FTS5 + Neo4j Property Graph & Prometric CBT Engine
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'cfa_l1_aug2027_state_v2';

  const DB = {
    schedule: null,
    documents: [],
    q1000: [],
    mocks: [],
    vocab: [],
    top100: [],
    byId: new Map(),
    docById: new Map(),
    modById: new Map(),
    termByPhrase: new Map(),
    termById: new Map(),
    termRegex: null,
    graphBundle: null,
    ocrIndex: null,
    hasBackendApi: true,
  };

  async function ensureGraphBundle() {
    if (DB.graphBundle) return DB.graphBundle;
    try {
      const r = await fetch('./data/graph_bundle.json');
      if (r.ok) DB.graphBundle = await r.json();
    } catch (_) {}
    return DB.graphBundle;
  }

  async function ensureOcrIndex() {
    if (DB.ocrIndex) return DB.ocrIndex;
    try {
      const r = await fetch('./data/ocr_index.json');
      if (r.ok) DB.ocrIndex = await r.json();
    } catch (_) {}
    return DB.ocrIndex || [];
  }

  let State = {
    theme: localStorage.getItem('cfa_theme') || 'light',
    termMode: localStorage.getItem('cfa_term_mode') || 'inline', // 'inline' | 'tap' | 'off'
    completedDays: {},
    dayMastery: {},
    qHistory: {},
    bookmarks: {},
    notes: {},
    masteredMistakes: {},
    masteredVocab: {},
    mockAttempts: [],
    activeExam: null,
  };

  const UI = {
    view: 'schedule',
    schedMonth: '2026-11',
    schedFilter: 'all', // all | weekday | weekend | holiday | p1 | p2 | p3
    schedSearch: '',
    expandedSubj: null,
    justCheckedDate: null,

    // Study Hub state
    hubSubj: 'quant',
    hubModId: 'mod_quant_1',
    hubDocId: '',
    hubPage: 1,
    hubZoom: false,
    hubBookSpread: false,
    hubInvertDark: false,
    hubOcrText: '',
    hubOcrLoading: false,

    // Q1000 & Section Bank state
    qSubj: 'quant',
    qModId: 'all',
    showSecStrip: true,
    qFilter: 'all',
    qSearch: '',
    qIndex: 0,
    qInstantReveal: false,
    qTempChoice: {},
    qRevealed: {},
    qStruck: {},

    // Mistake Vault state
    mTab: 'mistakes',
    mSubj: 'all',

    // Knowledge Graph & SQL DB state
    kgTab: 'graph', // graph | search | sql
    kgSubj: 'fi',
    kgSelectedNode: null,
    ftsQuery: 'modified duration',
    ftsType: 'all',
    ftsResults: [],
    sqlQuery: "SELECT s.name_en AS subject, s.weight_2027, COUNT(DISTINCT m.id) AS modules, s.lecture_pages, s.q1000_count\nFROM subjects s\nLEFT JOIN modules m ON m.subject_code = s.code\nGROUP BY s.code\nORDER BY s.order_no;",
    sqlResult: null,

    // Toolkit state
    tkTab: 'vocab',
    vocSubj: 'all',
    vocSearch: '',
    vocIndex: 0,
    vocFlipped: false,
    kpSubj: 'all',
    kpSearch: '',

    // Calculator & iPhone Duo Split-Pane state
    calcMode: 'emulator',
    duoSplitCalc: false,
    tvm: { N: 10, IY: 6, PV: -1000, PMT: 0, FV: 1790.85, bgn: false, lastResult: 'Enter 4 values and click CPT on the 5th register.' },
    cf: { I: 8, cf0: -1000, flows: [{ c: 300, f: 1 }, { c: 400, f: 1 }, { c: 500, f: 1 }, { c: 0, f: 1 }, { c: 0, f: 1 }], lastResult: 'Enter discount rate I% and cash flows, then click CPT NPV or CPT IRR.' },

    // CBT Exam runtime
    examTimerInterval: null,
    examHideTimer: false,
    examMatrixFilter: 'all',
    reviewAttempt: null,
    reviewIndex: 0,
  };

  const SUBJECTS_LIST = [
    { code: 'quant', en: 'Quantitative Methods', zh: '数量分析' },
    { code: 'econ', en: 'Economics', zh: '经济学' },
    { code: 'fsa', en: 'Financial Statement Analysis', zh: '财务报表分析' },
    { code: 'corp', en: 'Corporate Issuers', zh: '公司金融' },
    { code: 'equity', en: 'Equity Investments', zh: '股权投资' },
    { code: 'fi', en: 'Fixed Income', zh: '固定收益' },
    { code: 'deriv', en: 'Derivatives', zh: '衍生品' },
    { code: 'alt', en: 'Alternative Investments', zh: '另类投资' },
    { code: 'pm', en: 'Portfolio Management', zh: '组合管理' },
    { code: 'ethics', en: 'Ethical & Professional Standards', zh: '职业道德' },
  ];

  // ==========================================================================
  // Persistence, Theme & Bilingual Term Compiler
  // ==========================================================================

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('cfa_l1_aug2027_state_v1');
      if (raw) Object.assign(State, JSON.parse(raw));
    } catch (_) {}
  }

  let syncTimer = null;
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(State)); } catch (_) {}
    updateBadges();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      fetch('./api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(State),
      }).catch(() => {});
    }, 600);
  }

  function applyTheme(theme) {
    State.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('cfa_theme', theme);
  }

  function setTermMode(mode) {
    State.termMode = mode;
    localStorage.setItem('cfa_term_mode', mode);
    document.querySelectorAll('[data-tmode]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tmode') === mode);
    });
    const mBtn = document.getElementById('mobile-term-btn');
    if (mBtn) {
      mBtn.textContent = mode === 'inline' ? 'CN: Inline' : (mode === 'tap' ? 'CN: Tap' : 'CN: Off');
    }
    render();
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function compileTermAnnotator() {
    DB.termById.clear();
    DB.termByPhrase.clear();
    const phrases = [];
    for (const v of DB.vocab) {
      DB.termById.set(v.id, v);
      if (!v.annotatable || !v.termZh) continue;
      const p = (v.matchPhrase || v.termEn || '').trim();
      if (p.length < 6 || p.length > 48) continue;
      const low = p.toLowerCase();
      if (!DB.termByPhrase.has(low)) {
        DB.termByPhrase.set(low, v);
        phrases.push(p);
      }
    }
    // Sort longest first so "Modified Duration" matches before "Duration"
    phrases.sort((a, b) => b.length - a.length);
    const topPhrases = phrases.slice(0, 1450).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (topPhrases.length > 0) {
      DB.termRegex = new RegExp(`\\b(${topPhrases.join('|')})\\b`, 'gi');
    }
  }

  // Safely annotate English text with inline or tap/hover Chinese technical terms
  function annotateText(rawText, insideButton = false) {
    const safe = escapeHtml(rawText);
    if (State.termMode === 'off' || !DB.termRegex) return safe;

    const seenInBlock = new Set();
    return safe.replace(DB.termRegex, match => {
      const v = DB.termByPhrase.get(match.toLowerCase());
      if (!v) return match;
      // Annotate only first occurrence of each term inside a single paragraph/option to keep reading clean
      const key = v.id;
      const isFirst = !seenInBlock.has(key);
      seenInBlock.add(key);

      if (State.termMode === 'inline' && isFirst) {
        return `<span class="cn-term" data-termid="${v.id}" title="${escapeHtml(v.termZh)}: ${escapeHtml(v.definitionZh)}">${match}<span class="cn-ruby-tag">[${escapeHtml(v.termZh)}]</span></span>`;
      }
      if (!insideButton) {
        return `<span class="cn-term" data-termid="${v.id}" title="${escapeHtml(v.termZh)} — Tap for definition">${match}</span>`;
      }
      return match;
    });
  }

  async function openTermInspector(termId) {
    const v = DB.termById.get(termId);
    if (!v) return;
    const backdrop = document.getElementById('term-modal-backdrop');
    document.getElementById('term-modal-subj').textContent = `${v.subjectEn || 'CFA Glossary'} · ${v.module || ''}`;
    document.getElementById('term-modal-title').textContent = `${v.termEn} · ${v.termZh}`;
    const body = document.getElementById('term-modal-body');
    body.innerHTML = `
      <div style="font-size: 14.5px; color: var(--text-primary); line-height: 1.6; padding: 12px 14px; background: var(--bg-subtle); border-radius: 8px; margin-bottom: 14px;">
        ${escapeHtml(v.definitionZh || 'Core CFA financial terminology.')}
      </div>
      <div id="term-linked-qs" style="font-size: 13px; color: var(--text-secondary);">Checking Knowledge Graph for linked practice questions…</div>
    `;
    backdrop.classList.add('open');

    try {
      let d = { questions: [], slides: [] };
      if (DB.hasBackendApi) {
        const r = await fetch(`./api/term-links?id=${encodeURIComponent(v.id)}`);
        if (r.ok) d = await r.json();
      } else {
        const gb = await ensureGraphBundle();
        if (gb && gb.termLinks && gb.termLinks[v.id]) d = gb.termLinks[v.id];
      }
      const qHost = document.getElementById('term-linked-qs');
      if (!qHost) return;
      const hasSlides = d.slides && d.slides.length > 0;
      const hasQs = d.questions && d.questions.length > 0;
      if (!hasSlides && !hasQs) {
        qHost.innerHTML = `<span style="color: var(--text-muted);">Tip: Search "${escapeHtml(v.termEn)}" in Graph &amp; SQL DB for full cross-material matches across all 9,300 OCR pages.</span>`;
      } else {
        let html = '';
        if (hasSlides) {
          html += `
            <div style="font-weight: 700; margin-bottom: 6px; color: var(--text-primary);">Explained in Courseware &amp; Textbooks:</div>
            <div style="display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px;">
              ${d.slides.slice(0, 4).map(s => `
                <button type="button" class="mod-nav-item term-jump-slide" data-doc="${escapeHtml(s.docId)}" data-pg="${s.page}" data-subj="${escapeHtml(s.subjectCode)}">
                  📄 <strong>${escapeHtml(s.title)}</strong> — <span class="mono" style="color:var(--brand);">Page ${s.page}</span>
                </button>
              `).join('')}
            </div>
          `;
        }
        if (hasQs) {
          html += `
            <div style="font-weight: 700; margin-bottom: 6px; color: var(--text-primary);">Tested in Linked Practice Questions:</div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${d.questions.slice(0, 4).map(q => `
                <button type="button" class="mod-nav-item term-jump-q" data-qid="${q.id}">
                  📘 <strong class="mono">${escapeHtml(q.source.toUpperCase())} #${q.num}</strong> — ${escapeHtml(q.preview)}…
                </button>
              `).join('')}
            </div>
          `;
        }
        qHost.innerHTML = html;
        qHost.querySelectorAll('.term-jump-slide').forEach(btn => {
          btn.addEventListener('click', () => {
            UI.hubSubj = btn.getAttribute('data-subj') || 'quant';
            UI.hubDocId = btn.getAttribute('data-doc');
            UI.hubPage = Number(btn.getAttribute('data-pg')) || 1;
            UI.hubOcrText = '';
            backdrop.classList.remove('open');
            switchView('hub');
          });
        });
        qHost.querySelectorAll('.term-jump-q').forEach(btn => {
          btn.addEventListener('click', () => {
            const targetQ = DB.byId.get(btn.getAttribute('data-qid'));
            backdrop.classList.remove('open');
            if (targetQ) jumpToSingleQuestion(targetQ);
          });
        });
      }
    } catch (_) {}
  }

  function jumpToSingleQuestion(qObj) {
    if (qObj.source === 'q1000') {
      UI.qSubj = qObj.subjectCode;
      UI.qFilter = 'all';
      UI.qSearch = '';
      const list = DB.q1000.filter(x => x.subjectCode === qObj.subjectCode);
      const idx = list.findIndex(x => x.id === qObj.id);
      UI.qIndex = idx >= 0 ? idx : 0;
      switchView('q1000');
    } else {
      State.bookmarks[qObj.id] = true;
      saveState();
      UI.mTab = 'saved';
      UI.mSubj = 'all';
      UI.qIndex = 0;
      switchView('mistakes');
    }
  }

  // ==========================================================================
  // Boot & Data Loading
  // ==========================================================================

  async function init() {
    loadLocalState();
    applyTheme(State.theme || 'light');
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    try {
      const hr = await fetch('./api/health');
      DB.hasBackendApi = hr.ok && (hr.headers.get('content-type') || '').includes('json');
    } catch (_) {
      DB.hasBackendApi = false;
    }

    try {
      const sr = await fetch('./api/state');
      if (sr.ok) {
        const remote = await sr.json();
        if (remote && Object.keys(remote).length && !Object.keys(State.qHistory).length && !Object.keys(State.completedDays).length) {
          Object.assign(State, remote);
        }
      }
    } catch (_) {}

    bindGlobalShellEvents();
    setTermMode(State.termMode || 'inline');

    const [schedR, docR, vocR, kpR, qR, mR] = await Promise.all([
      fetch('./data/schedule.json'),
      fetch('./data/documents.json'),
      fetch('./data/vocab.json'),
      fetch('./data/top100.json'),
      fetch('./data/q1000.json'),
      fetch('./data/mocks.json'),
    ]);

    if (schedR.ok) DB.schedule = await schedR.json();
    if (docR.ok) DB.documents = await docR.json();
    if (vocR.ok) DB.vocab = await vocR.json();
    if (kpR.ok) DB.top100 = await kpR.json();
    if (qR.ok) DB.q1000 = await qR.json();
    if (mR.ok) DB.mocks = await mR.json();

    DB.docById.clear();
    for (const d of DB.documents) DB.docById.set(d.id, d);

    DB.modById.clear();
    if (DB.schedule?.curriculum) {
      for (const s of DB.schedule.curriculum) {
        for (const m of s.modules) DB.modById.set(m.id, m);
      }
    }

    DB.byId.clear();
    for (const q of DB.q1000) DB.byId.set(q.id, q);
    for (const m of DB.mocks) {
      for (const q of m.questions) DB.byId.set(q.id, q);
    }

    compileTermAnnotator();

    const todayIso = getTodayIso();
    if (todayIso >= '2026-11-01' && todayIso <= '2027-08-31') {
      UI.schedMonth = todayIso.slice(0, 7);
    }
    initStudyHubDefaults('quant');
    updateBadges();
    render();
  }

  function initStudyHubDefaults(scode, modId) {
    UI.hubSubj = scode;
    const subjSpec = DB.schedule?.curriculum.find(c => c.code === scode);
    if (!subjSpec) return;
    const m = (modId && subjSpec.modules.find(x => x.id === modId)) || subjSpec.modules[0];
    if (m) {
      UI.hubModId = m.id;
      UI.hubDocId = m.docId || subjSpec.docs?.lecture || 'textbook_vol1';
      UI.hubPage = m.startPage || 1;
      UI.hubOcrText = '';
    }
  }

  // Expand tiny calculator-intro modules (M0.2) to include sibling TVM/CF foundation modules
  function expandEffectiveModIds(modIds) {
    const set = new Set(modIds || []);
    if (set.has('mod_quant_2') && set.size === 1) {
      set.add('mod_quant_1');
      set.add('mod_quant_3');
    }
    return Array.from(set);
  }

  function getSectionQuestions(modIds, allowMockSupplement = false) {
    const eff = new Set(expandEffectiveModIds(modIds));
    const q1000Pool = DB.q1000.filter(q => eff.has(q.moduleId));
    if (!allowMockSupplement && q1000Pool.length >= 4) return q1000Pool;
    const extra = [];
    for (const mk of DB.mocks) {
      for (const q of mk.questions) {
        if (eff.has(q.moduleId)) extra.push(q);
      }
    }
    return [...q1000Pool, ...extra];
  }

  function getModuleMastery(modId) {
    const pool = getSectionQuestions([modId], false);
    const total = pool.length;
    let done = 0;
    let correct = 0;
    for (const q of pool) {
      const h = State.qHistory[q.id];
      if (h) {
        done++;
        if (h.correct) correct++;
      }
    }
    const pct = done > 0 ? Math.round((correct / done) * 100) : null;
    let tier = 'untested';
    let badgeCls = '';
    let statusText = 'Untested';
    if (done > 0) {
      if (pct >= 75 && done >= Math.min(3, total)) {
        tier = 'mastered';
        badgeCls = 'badge-success';
        statusText = `✓ ${pct}% Mastered`;
      } else if (pct >= 55) {
        tier = 'progress';
        badgeCls = 'badge-gold';
        statusText = `${pct}% Reviewing`;
      } else {
        tier = 'weak';
        badgeCls = 'badge-danger';
        statusText = `⚠ ${pct}% Weak`;
      }
    }
    return { total, done, correct, pct, tier, badgeCls, statusText, pool };
  }

  function getDayMastery(dayObj) {
    if (!dayObj || dayObj.isHoliday) return null;
    const direct = State.dayMastery?.[dayObj.date] || null;
    const mids = dayObj.moduleIds && dayObj.moduleIds.length ? dayObj.moduleIds : (dayObj.moduleId ? [dayObj.moduleId] : []);
    const pool = mids.length ? getSectionQuestions(mids, true) : [];
    let done = 0, correct = 0;
    for (const q of pool) {
      const h = State.qHistory[q.id];
      if (h) { done++; if (h.correct) correct++; }
    }
    if (direct) {
      const cls = direct.pct >= 75 ? 'badge-success' : (direct.pct >= 55 ? 'badge-gold' : 'badge-danger');
      const tag = direct.pct >= 75 ? 'Mastered' : (direct.pct >= 55 ? 'Solidifying' : 'Needs Review');
      return { tested: true, pct: direct.pct, score: direct.score, total: direct.total, poolSize: pool.length, badgeCls: cls, label: `🎯 ${direct.pct}% (${direct.score}/${direct.total}) · ${tag}` };
    }
    if (done > 0) {
      const pct = Math.round((correct / done) * 100);
      const cls = pct >= 75 ? 'badge-success' : (pct >= 55 ? 'badge-gold' : 'badge-danger');
      return { tested: true, pct, score: correct, total: done, poolSize: pool.length, badgeCls: cls, label: `📊 ${pct}% (${done}/${pool.length} Qs)` };
    }
    return { tested: false, pct: null, poolSize: pool.length, badgeCls: '', label: `${pool.length} Section Qs` };
  }

  function jumpToSectionQBank(scode, modId) {
    if (scode && scode !== 'all' && scode !== 'mock') UI.qSubj = scode;
    UI.qModId = modId || 'all';
    UI.qFilter = 'all';
    UI.qSearch = '';
    UI.qIndex = 0;
    switchView('q1000');
  }

  function launchMasteryQuiz({ title, moduleIds, subjectCode, linkedDate = null, targetCount = 12 }) {
    let pool = [];
    if (moduleIds && moduleIds.length) {
      pool = getSectionQuestions(moduleIds, true);
    }
    if (pool.length < 5 && subjectCode && subjectCode !== 'all' && subjectCode !== 'mock') {
      const extra = DB.q1000.filter(q => q.subjectCode === subjectCode && !pool.some(p => p.id === q.id));
      pool = [...pool, ...extra];
    }
    if (!pool.length) pool = DB.q1000.slice(0, 20);

    // Smart Selection: 1) Unattempted in these sections -> 2) Missed in these sections -> 3) Mastered review
    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
    const unseen = shuffle(pool.filter(q => !State.qHistory[q.id]));
    const missed = shuffle(pool.filter(q => State.qHistory[q.id] && !State.qHistory[q.id].correct));
    const seenOk = shuffle(pool.filter(q => State.qHistory[q.id] && State.qHistory[q.id].correct));
    const picked = [...unseen, ...missed, ...seenOk].slice(0, Math.min(targetCount, pool.length));

    startMockSession({
      id: `mastery_${linkedDate || (moduleIds && moduleIds[0]) || Date.now()}`,
      title: title || 'Section Mastery Check',
      durationMinutes: Math.max(8, Math.ceil(picked.length * 1.5)),
      questions: picked,
      linkedDate,
      linkedMods: moduleIds || [],
      isMasteryCheck: true,
    });
    switchView('mocks');
  }

  function getTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getActiveMistakeIds() {
    return Object.entries(State.qHistory)
      .filter(([qid, h]) => h && h.wrongCount > 0 && !State.masteredMistakes[qid] && DB.byId.has(qid))
      .map(([qid]) => qid);
  }

  function updateBadges() {
    if (DB.schedule) {
      const activeTotal = DB.schedule.days.filter(d => !d.isHoliday).length;
      const doneCnt = DB.schedule.days.filter(d => !d.isHoliday && State.completedDays[d.date]).length;
      const el = document.getElementById('badge-sched-pct');
      if (el) el.textContent = `${Math.round((doneCnt / Math.max(1, activeTotal)) * 100)}%`;
    }
    const qDone = DB.q1000.filter(q => State.qHistory[q.id]).length;
    const elQ = document.getElementById('badge-q1000-done');
    if (elQ) elQ.textContent = `${qDone}/1000`;

    const elM = document.getElementById('badge-mistakes-cnt');
    if (elM) elM.textContent = String(getActiveMistakeIds().length);
  }

  function switchView(viewName) {
    UI.view = viewName;
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    render();
  }

  function bindGlobalShellEvents() {
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    // Global Term Annotation Mode Switcher
    document.querySelectorAll('[data-tmode]').forEach(btn => {
      btn.addEventListener('click', () => setTermMode(btn.getAttribute('data-tmode')));
    });
    document.getElementById('mobile-term-btn')?.addEventListener('click', () => {
      const order = ['inline', 'tap', 'off'];
      const next = order[(order.indexOf(State.termMode) + 1) % order.length];
      setTermMode(next);
    });

    // Delegated click for any annotated technical term (.cn-term)
    document.body.addEventListener('click', e => {
      const rubyTag = e.target.closest('.cn-ruby-tag');
      const termSpan = e.target.closest('.cn-term');
      if (rubyTag && termSpan) {
        e.preventDefault();
        e.stopPropagation();
        openTermInspector(termSpan.getAttribute('data-termid'));
        return;
      }
      if (termSpan && !e.target.closest('.option-btn')) {
        e.preventDefault();
        e.stopPropagation();
        openTermInspector(termSpan.getAttribute('data-termid'));
      }
    });

    const termBackdrop = document.getElementById('term-modal-backdrop');
    document.getElementById('term-close-btn')?.addEventListener('click', () => termBackdrop.classList.remove('open'));
    termBackdrop?.addEventListener('click', e => { if (e.target === termBackdrop) termBackdrop.classList.remove('open'); });

    const toggleTheme = () => applyTheme(State.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('desktop-theme-btn')?.addEventListener('click', toggleTheme);
    document.getElementById('mobile-theme-btn')?.addEventListener('click', toggleTheme);

    // Calculator Modal
    const calcBackdrop = document.getElementById('calc-modal-backdrop');
    const openCalc = () => { calcBackdrop.classList.add('open'); renderCalculatorModal(); };
    document.getElementById('desktop-calc-btn')?.addEventListener('click', openCalc);
    document.getElementById('mobile-calc-btn')?.addEventListener('click', openCalc);
    document.getElementById('calc-close-btn')?.addEventListener('click', () => calcBackdrop.classList.remove('open'));
    document.getElementById('calc-open-lab-btn')?.addEventListener('click', () => {
      calcBackdrop.classList.remove('open');
      switchView('calculator');
    });
    calcBackdrop?.addEventListener('click', e => { if (e.target === calcBackdrop) calcBackdrop.classList.remove('open'); });
    document.querySelectorAll('[data-calcmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        UI.calcMode = btn.getAttribute('data-calcmode');
        document.querySelectorAll('[data-calcmode]').forEach(b => b.classList.toggle('active', b === btn));
        renderCalculatorModal();
      });
    });

    // iPhone & Colab Sync Modal
    const iosBackdrop = document.getElementById('ios-modal-backdrop');
    document.getElementById('desktop-ios-btn')?.addEventListener('click', () => iosBackdrop.classList.add('open'));
    document.getElementById('ios-close-btn')?.addEventListener('click', () => iosBackdrop.classList.remove('open'));
    iosBackdrop?.addEventListener('click', e => { if (e.target === iosBackdrop) iosBackdrop.classList.remove('open'); });

    document.getElementById('btn-jump-flashcards')?.addEventListener('click', () => {
      iosBackdrop.classList.remove('open');
      switchView('toolkit');
    });

    document.getElementById('btn-sync-colab')?.addEventListener('click', async () => {
      const st = document.getElementById('colab-sync-status');
      if (st) st.textContent = 'Checking Google Drive for Knowledge_DB/cfa_ocr_pack.json…';
      try {
        const r = await fetch('/api/sync-colab', { method: 'POST' });
        const d = await r.json();
        if (st) st.textContent = d.message || 'Done.';
      } catch (err) {
        if (st) st.textContent = 'Sync check failed: ' + err.message;
      }
    });

    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(State, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `CFA_L1_Progress_${getTodayIso()}.json`;
      a.click();
    });
    document.getElementById('input-import-json')?.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Object.assign(State, JSON.parse(String(reader.result)));
          applyTheme(State.theme || 'light');
          saveState();
          iosBackdrop.classList.remove('open');
          render();
        } catch (_) { alert('Invalid JSON backup file.'); }
      };
      reader.readAsText(file);
    });

    // iPhone Duo (iOS 27 / Safari 27.1) Dynamic Fold/Unfold & Posture Watcher
    let lastDuoBucket = '';
    const syncDuoViewportState = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const posture = navigator.devicePosture?.type || 'continuous';
      const segs = window.viewport?.segments ? window.viewport.segments.length : 1;
      let pose = 'desktop';
      if (posture === 'folded' || segs > 1) pose = 'duo-folded';
      else if (w <= 430) pose = 'duo-outer-portrait'; // e.g. 382×580 closed or 385×571 Split View
      else if (h <= 460 && w <= 700) pose = 'duo-outer-landscape'; // e.g. 594×368 closed landscape
      else if (w >= 620 && w < 860) pose = 'duo-inner-portrait'; // e.g. 669×867 unfolded portrait
      else if (w >= 860 && w <= 1024) pose = 'duo-inner-landscape'; // e.g. 951×585 unfolded book

      document.documentElement.setAttribute('data-duo-pose', pose);
      document.documentElement.setAttribute('data-device-posture', posture);

      // Re-render split-aware views cleanly if crossing the fold threshold (640px)
      const bucket = w >= 640 ? 'wide' : 'compact';
      if (lastDuoBucket && lastDuoBucket !== bucket) {
        if (bucket === 'compact' && UI.hubBookSpread) {
          UI.hubBookSpread = false;
          if (UI.view === 'hub') render();
        }
        if (UI.duoSplitCalc && ['mocks', 'q1000', 'mistakes'].includes(UI.view)) {
          render();
        }
      }
      lastDuoBucket = bucket;
    };
    syncDuoViewportState();
    window.addEventListener('resize', syncDuoViewportState);
    window.visualViewport?.addEventListener('resize', syncDuoViewportState);
    try {
      navigator.devicePosture?.addEventListener('change', syncDuoViewportState);
    } catch (_) {}

    window.addEventListener('keydown', e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      // Route physical keyboard to TI BA II Plus when popup modal is open in emulator mode or in BA II+ Lab
      if ((calcBackdrop?.classList.contains('open') && UI.calcMode === 'emulator') || UI.view === 'calculator') {
        if (e.key === 'Escape' && calcBackdrop?.classList.contains('open') && !window.BAIIPlus?.engine?.isTyping && !window.BAIIPlus?.engine?.currentValue) {
          calcBackdrop.classList.remove('open');
          return;
        }
        if (window.BAIIPlus?.handlePhysicalKeyEvent(e)) return;
      }
      // When Docked Split BA II+ is open alongside Mock/Practice questions on unfolded Duo/Desktop,
      // route numeric/math keys to calculator while keeping A/B/C/F/Arrows for the question!
      if (UI.duoSplitCalc && window.innerWidth >= 640 && ['mocks', 'q1000', 'mistakes'].includes(UI.view)) {
        if (/^[0-9.+\-*/^%=()]$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') {
          if (window.BAIIPlus?.handlePhysicalKeyEvent(e)) return;
        }
      }
      if (UI.view === 'mocks' && State.activeExam) {
        const k = e.key.toUpperCase();
        if (['A', 'B', 'C'].includes(k)) selectExamOption(k);
        else if (k === 'F') toggleExamFlag();
        else if (e.key === 'ArrowRight') stepExamQuestion(1);
        else if (e.key === 'ArrowLeft') stepExamQuestion(-1);
      } else if (UI.view === 'hub') {
        const step = UI.hubBookSpread ? 2 : 1;
        if (e.key === 'ArrowRight') stepHubPage(step);
        else if (e.key === 'ArrowLeft') stepHubPage(-step);
      }
    });
  }

  function render() {
    const root = document.getElementById('stage-root');
    if (!root) return;
    if (UI.view === 'schedule') renderScheduleView(root);
    else if (UI.view === 'hub') renderStudyHubView(root);
    else if (UI.view === 'mocks') renderMocksView(root);
    else if (UI.view === 'q1000') renderQ1000View(root);
    else if (UI.view === 'mistakes') renderMistakesView(root);
    else if (UI.view === 'graph') renderGraphDbView(root);
    else if (UI.view === 'calculator') renderCalculatorLabView(root);
    else if (UI.view === 'toolkit') renderToolkitView(root);
  }

  // ==========================================================================
  // VIEW 1: V2 STUDY PLAN (Weekdays 4.0h · Weekends 1.5h Drill · CN Holidays 0h)
  // ==========================================================================

  function renderScheduleView(root) {
    if (!DB.schedule) {
      root.innerHTML = `<div class="surface-panel"><h1 class="page-title">Loading Schedule…</h1></div>`;
      return;
    }

    const { meta, curriculum, days } = DB.schedule;
    const todayIso = getTodayIso();
    const daysToExam = Math.max(0, Math.ceil((new Date('2027-08-15T00:00:00') - new Date()) / 86400000));

    const completedHours = days.reduce((acc, d) => acc + (State.completedDays[d.date] ? d.studyHours : 0), 0);
    const totalAnswered = Object.keys(State.qHistory).length;
    const totalCorrect = Object.values(State.qHistory).filter(h => h.correct).length;
    const accPct = totalAnswered > 0 ? `${Math.round((totalCorrect / totalAnswered) * 100)}%` : '—';

    const todayObj = days.find(d => d.date === todayIso) || days[0];
    const isTodayChecked = Boolean(State.completedDays[todayObj.date]);

    const months = ['all', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08'];
    const filteredDays = days.filter(d => {
      if (UI.schedMonth !== 'all' && !d.date.startsWith(UI.schedMonth)) return false;
      if (UI.schedFilter === 'weekday' && d.dayType !== 'weekday_study') return false;
      if (UI.schedFilter === 'weekend' && d.dayType !== 'weekend_review') return false;
      if (UI.schedFilter === 'holiday' && !d.isHoliday) return false;
      if (UI.schedFilter === 'p1' && d.phaseNo !== 1) return false;
      if (UI.schedFilter === 'p2' && d.phaseNo !== 2) return false;
      if (UI.schedFilter === 'p3' && d.phaseNo !== 3) return false;
      if (UI.schedSearch) {
        const q = UI.schedSearch.toLowerCase();
        if (!`${d.date} ${d.title} ${d.subjectEn} ${d.tasks} ${d.holidayName}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">August 15–22, 2027 Official Exam Window · V2 Balanced Cadence</div>
          <h1 class="page-title">CFA Level I Master Study Plan</h1>
          <p class="page-desc"><strong>Weekdays (Mon–Fri): 4.0h</strong> Core Courseware &amp; Chapters · <strong>Weekends (Sat–Sun): 1.5h</strong> Light Question Drill &amp; Flashcard Review Only (No New Chapters) · <strong>21 Chinese Statutory Holidays: 0h</strong> Full Rest.</p>
        </div>
        <div class="header-actions">
          <a href="./downloads/CFA_L1_Aug2027_Schedule.ics" class="btn btn-primary">📅 Sync iPhone Calendar (.ics)</a>
          <a href="./downloads/CFA_L1_Aug2027_Schedule.csv" class="btn">📊 Export CSV</a>
        </div>
      </div>

      <section class="metrics-strip">
        <div class="metric-cell">
          <div class="metric-label">Countdown to Exam Window</div>
          <div class="metric-value">${daysToExam}d</div>
          <div class="metric-note">${meta.totalHolidayFreeDays}d Statutory Holidays Free</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Total Planned Study Budget</div>
          <div class="metric-value">${completedHours.toFixed(1)} / ${meta.totalStudyHours}h</div>
          <div class="metric-note">${meta.totalWeekdays} Wkdays (4h) + ${meta.totalWeekendReviewDays} Wknds (1.5h)</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Integrated Study Library</div>
          <div class="metric-value">${meta.totalLibraryPdfs} PDFs</div>
          <div class="metric-note">93 Modules · 3 Textbooks · Mindmaps</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Question Bank Progress</div>
          <div class="metric-value">${totalAnswered} / 1,900</div>
          <div class="metric-note">Accuracy: ${accPct} (Target ≥70%)</div>
        </div>
      </section>

      <!-- Today's Mission Card -->
      ${(() => {
        const tm = getDayMastery(todayObj);
        const todayMids = todayObj.moduleIds && todayObj.moduleIds.length ? todayObj.moduleIds : (todayObj.moduleId ? [todayObj.moduleId] : []);
        const targetQuizCnt = todayObj.isWeekend ? 20 : 12;
        return `
          <section class="today-spotlight">
            <div class="today-main">
              <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
                <span class="badge ${todayObj.isHoliday ? 'badge-holiday' : 'badge-brand'}">${escapeHtml(todayObj.date)} (${escapeHtml(todayObj.weekday)})</span>
                <span class="badge badge-gold">${todayObj.isHoliday ? '0h Holiday Off' : `${todayObj.studyHours}h ${todayObj.isWeekend ? 'Weekend Light Review' : 'Weekday Core Study'}`}</span>
                <span class="badge">${escapeHtml(todayObj.pagesInfo)}</span>
                ${tm ? `<span class="badge ${tm.badgeCls}">${escapeHtml(tm.label)}</span>` : ''}
              </div>
              <div class="today-title">${annotateText(todayObj.title)}</div>
              <p class="today-tasks">${annotateText(todayObj.tasks)}</p>
              ${UI.justCheckedDate === todayObj.date && tm && !State.dayMastery?.[todayObj.date] ? `
                <div class="post-task-prompt">
                  <span>✓ <strong>Today's study task logged!</strong> Verify your retention on today's sections (${todayMids.length || 1} module${todayMids.length === 1 ? '' : 's'}):</span>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-today-prompt-quiz">🎯 Start ${targetQuizCnt}-Q Mastery Check →</button>
                </div>
              ` : ''}
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              ${!todayObj.isHoliday ? `
                <button type="button" class="btn ${isTodayChecked ? '' : 'btn-primary'}" id="btn-toggle-today">
                  ${isTodayChecked ? `✓ Logged (${todayObj.studyHours}h)` : `Complete Today (${todayObj.studyHours}h)`}
                </button>
                <button type="button" class="btn btn-primary" id="btn-today-mastery">
                  🎯 ${State.dayMastery?.[todayObj.date] ? `Retake Mastery (${State.dayMastery[todayObj.date].pct}%)` : `Check Mastery (${targetQuizCnt} Qs)`}
                </button>
                <button type="button" class="btn btn-primary" id="btn-today-coach" onclick="window.Coach && window.Coach.open({ moduleIds: ${escapeHtml(JSON.stringify(todayMids))}, subjectCode: '${todayObj.subjectCode}' })">
                  🎓 Coach Drill
                </button>
                <button type="button" class="btn" id="btn-today-hub" data-subj="${todayObj.subjectCode}" data-mod="${todayObj.moduleId || ''}">
                  📚 Study Hub
                </button>
                <button type="button" class="btn" id="btn-today-drill" data-subj="${todayObj.subjectCode}" data-mod="${todayMids[0] || ''}">
                  📘 Section Qs →
                </button>
              ` : ''}
            </div>
          </section>
        `;
      })()}

      <!-- Curriculum & Courseware Allocation Table -->
      <section class="surface-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Curriculum Allocation &amp; 96-Section Mastery Tracker</h2>
            <div style="font-size: 13px; color: var(--text-secondary);">Click any topic row to expand all individual Sections/Modules, view per-section mastery %, practice section Q-Bank, or launch a Section Mastery Check.</div>
          </div>
          <span class="badge badge-brand">96 Sections · 176 Weekdays + 66 Weekend Drills</span>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order &amp; Topic</th>
                <th>Session</th>
                <th>2027 Weight</th>
                <th>Class Video</th>
                <th>Core Slides</th>
                <th>Section Mastery</th>
                <th>Phase 1 (Wkdays)</th>
                <th>Phase 2 (Wkdays)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${curriculum.map(c => {
                const masteredMods = c.modules.filter(m => getModuleMastery(m.id).tier === 'mastered').length;
                return `
                  <tr class="subj-summary-row" data-exp="${c.code}" style="cursor: pointer;">
                    <td><strong>${c.order}. ${escapeHtml(c.en)}</strong><br/><span style="font-size:12px; color:var(--text-muted);">${escapeHtml(c.zh)} · Click to view ${c.modules.length} sections</span></td>
                    <td class="mono">S${c.session}</td>
                    <td class="mono"><span class="badge badge-gold">${escapeHtml(c.weight2027)}</span></td>
                    <td class="mono">${c.videoHours}h</td>
                    <td class="mono">${c.lecturePages}p <span style="color:var(--text-muted);">(${c.modules.length}M)</span></td>
                    <td class="mono"><span class="badge ${masteredMods === c.modules.length ? 'badge-success' : (masteredMods > 0 ? 'badge-brand' : '')}">${masteredMods}/${c.modules.length} Mastered</span></td>
                    <td class="mono"><strong>${c.phase1Days}d</strong> (${c.phase1Hours}h)</td>
                    <td class="mono"><strong>${c.phase2Days}d</strong> (${c.phase2Hours}h)</td>
                    <td style="white-space: nowrap;">
                      <button type="button" class="btn btn-primary btn-sm btn-open-hub" data-subj="${c.code}">Study Hub</button>
                      <button type="button" class="btn btn-sm btn-drill-subj" data-subj="${c.code}">Sections (${c.q1000Count}Q)</button>
                    </td>
                  </tr>
                  ${UI.expandedSubj === c.code ? `
                    <tr>
                      <td colspan="9" style="background: var(--bg-subtle); padding: 14px 18px;">
                        <div class="sec-mastery-grid">
                          ${c.modules.map(m => {
                            const ms = getModuleMastery(m.id);
                            const barW = ms.total > 0 ? Math.round((ms.done / ms.total) * 100) : 0;
                            return `
                              <div class="sec-mastery-card tier-${ms.tier}">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                                  <span class="mono" style="font-size:11.5px; color:var(--brand); font-weight:700;">p.${m.startPage}–${m.endPage} · ${ms.done}/${ms.total} Qs</span>
                                  <span class="badge ${ms.badgeCls}" style="font-size:11px; padding:2px 7px;">${escapeHtml(ms.statusText)}</span>
                                </div>
                                <div style="font-weight:700; font-size:13.5px; margin-bottom:7px; line-height:1.35;">${escapeHtml(m.titleEn)}</div>
                                <div class="sec-prog-track"><div class="sec-prog-fill" style="width:${barW}%;"></div></div>
                                <div style="display:flex; gap:6px; margin-top:9px;">
                                  <button type="button" class="btn btn-sm btn-jump-mod" data-subj="${c.code}" data-mod="${m.id}" style="flex:1; padding:4px 7px; font-size:11.5px;">📚 Slides</button>
                                  <button type="button" class="btn btn-sm btn-sec-qbank" data-subj="${c.code}" data-mod="${m.id}" style="flex:1; padding:4px 7px; font-size:11.5px;">📘 Practice</button>
                                  <button type="button" class="btn btn-primary btn-sm btn-sec-quiz" data-subj="${c.code}" data-mod="${m.id}" data-mtitle="${escapeHtml(m.titleEn)}" style="padding:4px 9px; font-size:11.5px;">🎯 Check</button>
                                </div>
                              </div>
                            `;
                          }).join('')}
                        </div>
                      </td>
                    </tr>
                  ` : ''}
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Daily Timeline Checklist -->
      <section class="surface-panel">
        <div class="panel-head">
          <h2 class="panel-title">Day-by-Day Schedule &amp; Post-Task Mastery Log (${filteredDays.length} days shown)</h2>
          <span class="badge badge-holiday">21 Statutory Holiday Days Excluded (0h)</span>
        </div>

        <div class="filter-bar">
          <select class="select-input" id="sched-month-sel">
            ${months.map(m => `<option value="${m}" ${UI.schedMonth === m ? 'selected' : ''}>${m === 'all' ? 'All Months (Nov 2026 – Aug 2027)' : m}</option>`).join('')}
          </select>
          <select class="select-input" id="sched-flt-sel">
            <option value="all" ${UI.schedFilter === 'all' ? 'selected' : ''}>All Day Types</option>
            <option value="weekday" ${UI.schedFilter === 'weekday' ? 'selected' : ''}>Weekdays Only (4.0h Study)</option>
            <option value="weekend" ${UI.schedFilter === 'weekend' ? 'selected' : ''}>Weekends Only (1.5h Light Drill &amp; Review)</option>
            <option value="holiday" ${UI.schedFilter === 'holiday' ? 'selected' : ''}>🎉 Chinese Statutory Holidays (0h Off)</option>
            <option value="p1" ${UI.schedFilter === 'p1' ? 'selected' : ''}>Phase 1 · Core Curriculum</option>
            <option value="p2" ${UI.schedFilter === 'p2' ? 'selected' : ''}>Phase 2 · Crash Review &amp; 1000-Q</option>
            <option value="p3" ${UI.schedFilter === 'p3' ? 'selected' : ''}>Phase 3 · 5 Full CBT Mocks</option>
          </select>
          <input type="search" class="text-input" id="sched-search-inp" placeholder="Search module, topic, or date…" value="${escapeHtml(UI.schedSearch)}" />
        </div>

        <div class="schedule-list">
          ${filteredDays.map(d => {
            const checked = Boolean(State.completedDays[d.date]);
            const dm = getDayMastery(d);
            const showPrompt = UI.justCheckedDate === d.date && !State.dayMastery?.[d.date] && !d.isHoliday;
            return `
              <div class="sched-row ${d.isHoliday ? 'is-holiday' : ''} ${d.isWeekend ? 'is-weekend' : ''} ${checked ? 'is-done' : ''}">
                <div>
                  ${d.isHoliday
                    ? '<span style="font-size:18px;">🎉</span>'
                    : `<input type="checkbox" class="sched-check" data-date="${d.date}" ${checked ? 'checked' : ''} />`
                  }
                </div>
                <div class="sched-date-col">
                  ${escapeHtml(d.date)}
                  <span class="sched-wk">${escapeHtml(d.weekday)} · ${d.isHoliday ? 'Holiday' : (d.isWeekend ? 'Weekend Drill' : `Wkday #${d.studyDayNo}`)}</span>
                </div>
                <div class="sched-info-col">
                  <div class="sched-info-title">${annotateText(d.title)}</div>
                  <div class="sched-info-sub">${annotateText(d.tasks)}</div>
                  ${showPrompt ? `
                    <div class="post-task-prompt" style="margin-top:8px;">
                      <span>✓ <strong>Task completed!</strong> Check your mastery on this day's sections:</span>
                      <button type="button" class="btn btn-primary btn-sm btn-day-quiz" data-date="${d.date}" style="padding:3px 9px; font-size:11.5px;">🎯 Start Mastery Check →</button>
                    </div>
                  ` : ''}
                </div>
                <div class="sched-meta-col">
                  <div style="display:flex; gap:5px; flex-wrap:wrap; justify-content:flex-end;">
                    <span class="badge ${d.isHoliday ? 'badge-holiday' : (d.isWeekend ? 'badge-gold' : 'badge-brand')}">
                      ${d.isHoliday ? '0h Rest' : `${d.studyHours}h · Σ${d.cumulativeHours}h`}
                    </span>
                    ${dm && dm.tested ? `<span class="badge ${dm.badgeCls}">${escapeHtml(dm.label)}</span>` : ''}
                  </div>
                  ${!d.isHoliday ? `
                    <div style="display:flex; gap:5px; flex-wrap:wrap; justify-content:flex-end;">
                      ${d.subjectCode === 'mock'
                        ? `<button type="button" class="btn btn-primary btn-sm btn-go-mocks" style="padding:3px 8px; font-size:11.5px;">⏱ Open CBT Mocks →</button>`
                        : `
                          <button type="button" class="btn btn-primary btn-sm btn-day-quiz" data-date="${d.date}" style="padding:3px 8px; font-size:11.5px;">🎯 ${State.dayMastery?.[d.date] ? 'Retest' : 'Check Mastery'}</button>
                          ${d.subjectCode !== 'all' ? `<button type="button" class="btn btn-sm btn-row-hub" data-subj="${d.subjectCode}" data-mod="${d.moduleId || ''}" style="padding:3px 8px; font-size:11.5px;">📚 Hub</button>` : ''}
                        `
                      }
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    const runDayQuiz = dayObj => {
      if (!dayObj) return;
      if (dayObj.subjectCode === 'mock') { switchView('mocks'); return; }
      const mids = dayObj.moduleIds && dayObj.moduleIds.length ? dayObj.moduleIds : (dayObj.moduleId ? [dayObj.moduleId] : []);
      launchMasteryQuiz({
        title: `${dayObj.date} Post-Task Mastery Check · ${dayObj.subjectEn}`,
        moduleIds: mids,
        subjectCode: dayObj.subjectCode,
        linkedDate: dayObj.date,
        targetCount: dayObj.isWeekend ? 20 : 12,
      });
    };

    document.getElementById('btn-toggle-today')?.addEventListener('click', () => {
      const nextVal = !State.completedDays[todayObj.date];
      if (nextVal) {
        State.completedDays[todayObj.date] = true;
        UI.justCheckedDate = todayObj.date;
      } else {
        delete State.completedDays[todayObj.date];
        UI.justCheckedDate = null;
      }
      saveState();
      render();
    });
    document.getElementById('btn-today-mastery')?.addEventListener('click', () => runDayQuiz(todayObj));
    document.getElementById('btn-today-prompt-quiz')?.addEventListener('click', () => runDayQuiz(todayObj));
    document.getElementById('btn-today-hub')?.addEventListener('click', e => {
      const sc = e.currentTarget.getAttribute('data-subj');
      const mid = e.currentTarget.getAttribute('data-mod');
      initStudyHubDefaults(sc && sc !== 'all' && sc !== 'mock' ? sc : 'quant', mid);
      switchView('hub');
    });
    document.getElementById('btn-today-drill')?.addEventListener('click', e => {
      const sc = e.currentTarget.getAttribute('data-subj');
      const mid = e.currentTarget.getAttribute('data-mod');
      if (sc === 'mock') switchView('mocks');
      else jumpToSectionQBank(sc, mid || 'all');
    });

    root.querySelectorAll('.subj-summary-row').forEach(tr => {
      tr.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        const code = tr.getAttribute('data-exp');
        UI.expandedSubj = UI.expandedSubj === code ? null : code;
        render();
      });
    });

    root.querySelectorAll('.btn-open-hub, .btn-jump-mod, .btn-row-hub').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        initStudyHubDefaults(btn.getAttribute('data-subj'), btn.getAttribute('data-mod'));
        switchView('hub');
      });
    });

    root.querySelectorAll('.btn-drill-subj').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        jumpToSectionQBank(btn.getAttribute('data-subj'), 'all');
      });
    });

    root.querySelectorAll('.btn-sec-qbank').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        jumpToSectionQBank(btn.getAttribute('data-subj'), btn.getAttribute('data-mod'));
      });
    });

    root.querySelectorAll('.btn-sec-quiz').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const modId = btn.getAttribute('data-mod');
        const sc = btn.getAttribute('data-subj');
        const mtitle = btn.getAttribute('data-mtitle');
        launchMasteryQuiz({
          title: `Section Mastery Check · ${mtitle}`,
          moduleIds: [modId],
          subjectCode: sc,
          targetCount: 10,
        });
      });
    });

    root.querySelectorAll('.btn-day-quiz').forEach(btn => {
      btn.addEventListener('click', () => {
        const dt = btn.getAttribute('data-date');
        const dayObj = days.find(x => x.date === dt);
        runDayQuiz(dayObj);
      });
    });

    root.querySelectorAll('.btn-go-mocks').forEach(btn => btn.addEventListener('click', () => switchView('mocks')));

    document.getElementById('sched-month-sel')?.addEventListener('change', e => { UI.schedMonth = e.target.value; render(); });
    document.getElementById('sched-flt-sel')?.addEventListener('change', e => { UI.schedFilter = e.target.value; render(); });
    document.getElementById('sched-search-inp')?.addEventListener('input', e => {
      UI.schedSearch = e.target.value;
      render();
      const inp = document.getElementById('sched-search-inp');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    root.querySelectorAll('.sched-check').forEach(chk => {
      chk.addEventListener('change', () => {
        const dt = chk.getAttribute('data-date');
        if (chk.checked) {
          State.completedDays[dt] = true;
          UI.justCheckedDate = dt;
        } else {
          delete State.completedDays[dt];
          if (UI.justCheckedDate === dt) UI.justCheckedDate = null;
        }
        saveState();
        render();
      });
    });
  }

  // ==========================================================================
  // VIEW 2: INTEGRATED STUDY HUB (English Study Guides + All 45 PDFs Reader)
  // ==========================================================================

  function stepHubPage(delta) {
    const doc = DB.docById.get(UI.hubDocId);
    if (!doc) return;
    const next = Math.min(doc.pageCount, Math.max(1, UI.hubPage + delta));
    if (next !== UI.hubPage) {
      UI.hubPage = next;
      UI.hubOcrText = '';
      render();
    }
  }

  function renderStudyHubView(root) {
    if (!DB.schedule) {
      root.innerHTML = `<div class="surface-panel">Loading Study Hub…</div>`;
      return;
    }

    const subjSpec = DB.schedule.curriculum.find(c => c.code === UI.hubSubj) || DB.schedule.curriculum[0];
    const activeMod = subjSpec.modules.find(m => m.id === UI.hubModId) || subjSpec.modules[0];

    // Gather all relevant documents for this subject + shared textbooks/EOC/formulas
    const subjDocs = DB.documents.filter(d => d.subjectCode === subjSpec.code);
    const sharedDocs = DB.documents.filter(d => d.subjectCode === 'all');
    const availableDocs = [...subjDocs, ...sharedDocs];

    if (!UI.hubDocId || !DB.docById.has(UI.hubDocId)) {
      UI.hubDocId = activeMod?.docId || (availableDocs[0] && availableDocs[0].id) || '';
    }
    const activeDoc = DB.docById.get(UI.hubDocId);

    // Terms belonging to this subject/module
    const modTerms = DB.vocab.filter(v => v.subjectCode === subjSpec.code).slice(0, 18);
    // High-frequency concepts for this subject
    const subjConcepts = DB.top100.filter(k => k.subjectCode === subjSpec.code);

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">All-in-One English Study Base + Courseware &amp; Textbook Reader</div>
          <h1 class="page-title">${escapeHtml(subjSpec.en)} <span style="font-weight: 400; color: var(--text-muted); font-size: 20px;">(${escapeHtml(subjSpec.zh)} · ${subjSpec.weight2027})</span></h1>
          <p class="page-desc">${annotateText(subjSpec.coreSummaryEn)}</p>
        </div>
        <div class="header-actions">
          <select class="select-input" id="hub-subj-sel" style="font-weight: 700;">
            ${DB.schedule.curriculum.map(c => `<option value="${c.code}" ${c.code === subjSpec.code ? 'selected' : ''}>${c.order}. ${c.en} (${c.zh})</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary" id="hub-sec-quiz-btn">🎯 Check Section Mastery</button>
          <button type="button" class="btn" id="hub-drill-btn">📘 Practice Section Qs →</button>
        </div>
      </div>

      <div class="hub-grid">
        <!-- Left Column: Learning Modules & Material Decks -->
        <aside style="display: flex; flex-direction: column; gap: 16px;">
          <div class="surface-panel" style="padding: 16px; margin-bottom: 0;">
            <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 10px;">Learning Modules (${subjSpec.modules.length})</div>
            <div class="module-nav-list">
              ${subjSpec.modules.map(m => {
                const ms = getModuleMastery(m.id);
                return `
                  <button type="button" class="mod-nav-item ${m.id === activeMod.id ? 'active' : ''}" data-hmod="${m.id}">
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--brand); font-family: var(--font-mono); font-weight: 700;">
                      <span>p.${m.startPage}–${m.endPage} (${ms.done}/${ms.total}Q)</span>
                      ${ms.pct !== null ? `<span class="badge ${ms.badgeCls}" style="font-size:10px; padding:1px 6px;">${ms.pct}%</span>` : ''}
                    </div>
                    <div style="font-weight: 600; margin-top: 2px;">${escapeHtml(m.titleEn)}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Quick Material Deck Switcher -->
          <div class="surface-panel" style="padding: 16px; margin-bottom: 0;">
            <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 10px;">Switch Material Deck</div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${availableDocs.map(d => `
                <button type="button" class="mod-nav-item ${d.id === UI.hubDocId ? 'active' : ''}" data-hdoc="${d.id}">
                  <span class="badge" style="font-size: 10.5px; padding: 1px 6px; margin-bottom: 3px;">${escapeHtml(d.category.toUpperCase())} · ${d.pageCount}p</span><br/>
                  <strong>${escapeHtml(d.titleEn)}</strong>
                </button>
              `).join('')}
            </div>
          </div>
        </aside>

        <!-- Right Column: Slide/Textbook High-DPI Reader + English Module Synthesis -->
        <div style="min-width: 0;">
          <!-- 1. Integrated High-DPI Courseware / Mindmap / Textbook / EOC Reader -->
          ${activeDoc ? `
            <section class="surface-panel">
              <div class="panel-head" style="margin-bottom: 10px;">
                <div>
                  <span class="badge badge-brand">${escapeHtml(activeDoc.category.toUpperCase())}</span>
                  <h2 class="panel-title" style="margin-top: 4px;">${escapeHtml(activeDoc.titleEn)}</h2>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  <button type="button" class="btn btn-sm" id="hub-eoc-q-btn">Official EOC Qs (p.${subjSpec.eocQPages[0]})</button>
                  <button type="button" class="btn btn-sm" id="hub-eoc-a-btn">EOC Solutions (p.${subjSpec.eocAPages[0]})</button>
                </div>
              </div>

              <div class="reader-toolbar">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <button type="button" class="btn btn-sm" id="hub-prev-pg" ${UI.hubPage <= 1 ? 'disabled' : ''}>← Prev</button>
                  <span class="mono" style="font-size: 13px; font-weight: 700;">Page</span>
                  <input type="number" min="1" max="${activeDoc.pageCount}" value="${UI.hubPage}" class="tvm-input" id="hub-pg-inp" style="width: 72px; padding: 5px 8px;" />
                  <span class="mono" style="font-size: 13px; color: var(--text-muted);">/ ${activeDoc.pageCount}</span>
                  <button type="button" class="btn btn-sm" id="hub-next-pg" ${UI.hubPage >= activeDoc.pageCount ? 'disabled' : ''}>Next →</button>
                </div>

                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  ${activeDoc.toc && activeDoc.toc.length > 0 ? `
                    <select class="select-input" id="hub-toc-sel" style="max-width: 220px; padding: 5px 8px; font-size: 12.5px;">
                      <option value="">Jump to TOC Chapter…</option>
                      ${activeDoc.toc.map(t => `<option value="${t.page}" ${t.page === UI.hubPage ? 'selected' : ''}>p.${t.page} · ${escapeHtml(t.title)}</option>`).join('')}
                    </select>
                  ` : ''}
                  <button type="button" class="btn btn-sm duo-spread-toggle ${UI.hubBookSpread ? 'btn-primary' : ''}" id="hub-spread-btn" title="iPhone Duo Unfolded 2-Page Book Spread">📖 ${UI.hubBookSpread ? '2-Page On' : '2-Page Book'}</button>
                  <button type="button" class="btn btn-sm ${UI.hubZoom ? 'btn-primary' : ''}" id="hub-zoom-btn">🔍 ${UI.hubZoom ? '100%' : '140%'}</button>
                  <button type="button" class="btn btn-sm ${UI.hubInvertDark ? 'btn-primary' : ''}" id="hub-inv-btn">◐ Dark Slide</button>
                  <button type="button" class="btn btn-primary btn-sm" id="hub-ocr-btn">✨ ${UI.hubOcrLoading ? 'Extracting…' : 'OCR & Annotate Slide'}</button>
                </div>
              </div>

              <div class="slide-viewport ${UI.hubZoom ? 'zoomed' : ''} ${UI.hubInvertDark ? 'invert-dark' : ''} ${UI.hubBookSpread ? 'book-spread' : ''}" id="hub-slide-box">
                <img id="hub-slide-img" src="./api/pdf/page?doc=${encodeURIComponent(activeDoc.id)}&page=${UI.hubPage}&dpi=${UI.hubZoom ? 170 : 135}" alt="Slide Page ${UI.hubPage}" />
                ${UI.hubBookSpread && UI.hubPage < activeDoc.pageCount ? `
                  <img id="hub-slide-img-right" src="./api/pdf/page?doc=${encodeURIComponent(activeDoc.id)}&page=${UI.hubPage + 1}&dpi=${UI.hubZoom ? 170 : 135}" alt="Slide Page ${UI.hubPage + 1}" />
                ` : ''}
              </div>

              ${UI.hubOcrText ? `
                <div style="margin-top: 14px; padding: 14px 16px; border-radius: 8px; background: var(--bg-subtle); border: 1px solid var(--border-strong);">
                  <div style="font-size: 12px; font-weight: 700; color: var(--brand); margin-bottom: 6px;">
                    Extracted Text &amp; Interactive Term Annotations (Indexed into SQLite FTS5):
                  </div>
                  <div style="font-size: 14px; line-height: 1.65; white-space: pre-line;">${annotateText(UI.hubOcrText)}</div>
                </div>
              ` : ''}
            </section>
          ` : ''}

          <!-- 2. English-First Module Study Guide & Equations -->
          <section class="surface-panel">
            <div class="panel-head">
              <div>
                <div class="eyebrow">English-First Curriculum Study Sheet</div>
                <h2 class="panel-title">${annotateText(activeMod.titleEn)}</h2>
              </div>
              <span class="badge badge-gold">Slides p.${activeMod.startPage}–${activeMod.endPage}</span>
            </div>

            ${activeMod.subtopics && activeMod.subtopics.length ? `
              <div style="margin-bottom: 16px;">
                <div style="font-size: 12.5px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 8px;">Module Sub-Topics Covered</div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  ${activeMod.subtopics.map(st => `<span class="badge">${escapeHtml(st)}</span>`).join('')}
                </div>
              </div>
            ` : ''}

            <div style="font-size: 12.5px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 6px;">
              Core ${escapeHtml(subjSpec.en)} Equations &amp; Decision Rules
            </div>
            <div class="formula-list">
              ${(subjSpec.keyFormulas || []).map(f => `<div class="formula-item">${annotateText(f)}</div>`).join('')}
            </div>

            <div style="font-size: 12.5px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin: 18px 0 8px;">
              Key Bilingual Proper Terms in ${escapeHtml(subjSpec.en)} (Tap Any Term to Inspect)
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 7px;">
              ${modTerms.map(v => `
                <button type="button" class="btn btn-sm hub-term-chip" data-tid="${v.id}">
                  <strong>${escapeHtml(v.termEn)}</strong> <span style="color: var(--gold); font-weight: 600;">${escapeHtml(v.termZh)}</span>
                </button>
              `).join('')}
            </div>
          </section>

          <!-- 3. High-Frequency Exam Concepts for This Topic -->
          ${subjConcepts.length > 0 ? `
            <section class="surface-panel">
              <div class="panel-head">
                <h2 class="panel-title">High-Frequency Exam Takeaways (${subjConcepts.length})</h2>
              </div>
              <div class="concept-grid">
                ${subjConcepts.slice(0, 6).map(k => `
                  <article class="concept-card" style="padding: 14px 16px;">
                    <h3 style="margin: 0 0 6px; font-size: 15px;">${annotateText(k.title)}</h3>
                    <div style="font-size: 13px; color: var(--text-secondary); white-space: pre-line;">${annotateText(k.content)}</div>
                  </article>
                `).join('')}
              </div>
            </section>
          ` : ''}
        </div>
      </div>
    `;

    document.getElementById('hub-subj-sel')?.addEventListener('change', e => {
      initStudyHubDefaults(e.target.value);
      render();
    });
    document.getElementById('hub-sec-quiz-btn')?.addEventListener('click', () => {
      launchMasteryQuiz({
        title: `Section Mastery Check · ${activeMod.titleEn}`,
        moduleIds: [activeMod.id],
        subjectCode: subjSpec.code,
        targetCount: 10,
      });
    });
    document.getElementById('hub-drill-btn')?.addEventListener('click', () => {
      jumpToSectionQBank(subjSpec.code, activeMod.id);
    });

    root.querySelectorAll('[data-hmod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = subjSpec.modules.find(x => x.id === btn.getAttribute('data-hmod'));
        if (m) {
          UI.hubModId = m.id;
          UI.hubDocId = m.docId;
          UI.hubPage = m.startPage;
          UI.hubOcrText = '';
          render();
        }
      });
    });

    root.querySelectorAll('[data-hdoc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const did = btn.getAttribute('data-hdoc');
        UI.hubDocId = did;
        if (did === 'eoc_questions') UI.hubPage = subjSpec.eocQPages[0];
        else if (did === 'eoc_solutions') UI.hubPage = subjSpec.eocAPages[0];
        else UI.hubPage = 1;
        UI.hubOcrText = '';
        render();
      });
    });

    document.getElementById('hub-eoc-q-btn')?.addEventListener('click', () => {
      UI.hubDocId = 'eoc_questions';
      UI.hubPage = subjSpec.eocQPages[0];
      UI.hubOcrText = '';
      render();
    });
    document.getElementById('hub-eoc-a-btn')?.addEventListener('click', () => {
      UI.hubDocId = 'eoc_solutions';
      UI.hubPage = subjSpec.eocAPages[0];
      UI.hubOcrText = '';
      render();
    });

    const pgStep = UI.hubBookSpread ? 2 : 1;
    document.getElementById('hub-prev-pg')?.addEventListener('click', () => stepHubPage(-pgStep));
    document.getElementById('hub-next-pg')?.addEventListener('click', () => stepHubPage(pgStep));
    document.getElementById('hub-pg-inp')?.addEventListener('change', e => {
      const p = parseInt(e.target.value || '1', 10);
      if (activeDoc) {
        UI.hubPage = Math.min(activeDoc.pageCount, Math.max(1, p));
        UI.hubOcrText = '';
        render();
      }
    });
    document.getElementById('hub-toc-sel')?.addEventListener('change', e => {
      if (e.target.value) {
        UI.hubPage = Number(e.target.value);
        UI.hubOcrText = '';
        render();
      }
    });
    document.getElementById('hub-slide-img')?.addEventListener('error', () => {
      const box = document.getElementById('hub-slide-box');
      if (box && activeDoc && activeDoc.driveFileId) {
        box.innerHTML = `
          <div style="width: 100%;">
            <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px 10px; font-size:12.5px; color:var(--text-secondary);">
              <span>Streaming directly from Google Drive (${escapeHtml(activeDoc.titleEn)})</span>
              <a href="https://drive.google.com/file/d/${encodeURIComponent(activeDoc.driveFileId)}/view" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Open in Drive App ↗</a>
            </div>
            <iframe src="https://drive.google.com/file/d/${encodeURIComponent(activeDoc.driveFileId)}/preview" style="width:100%; height:620px; border:0; border-radius:8px;" allow="autoplay"></iframe>
          </div>
        `;
      }
    });

    document.getElementById('hub-spread-btn')?.addEventListener('click', () => {
      UI.hubBookSpread = !UI.hubBookSpread;
      if (UI.hubBookSpread) UI.hubZoom = false;
      render();
    });
    document.getElementById('hub-zoom-btn')?.addEventListener('click', () => { UI.hubZoom = !UI.hubZoom; render(); });
    document.getElementById('hub-inv-btn')?.addEventListener('click', () => { UI.hubInvertDark = !UI.hubInvertDark; render(); });
    document.getElementById('hub-ocr-btn')?.addEventListener('click', async () => {
      if (!activeDoc || UI.hubOcrLoading) return;
      UI.hubOcrLoading = true;
      render();
      try {
        if (DB.hasBackendApi) {
          const r = await fetch(`./api/pdf/ocr?doc=${encodeURIComponent(activeDoc.id)}&page=${UI.hubPage}`);
          const d = await r.json();
          UI.hubOcrText = d.text || '(No text detected on this visual slide.)';
        } else {
          const idx = await ensureOcrIndex();
          const hit = idx.find(row => row[0] === activeDoc.id && row[1] === UI.hubPage);
          UI.hubOcrText = hit ? hit[4] : '(No pre-indexed OCR text for this page number.)';
        }
      } catch (err) {
        UI.hubOcrText = 'OCR lookup failed: ' + err.message;
      }
      UI.hubOcrLoading = false;
      render();
    });

    root.querySelectorAll('.hub-term-chip').forEach(btn => {
      btn.addEventListener('click', () => openTermInspector(btn.getAttribute('data-tid')));
    });
  }

  // ==========================================================================
  // VIEW 6: KNOWLEDGE GRAPH & SQLite FTS5 STUDIO (Neo4j-Style Graph + SQL)
  // ==========================================================================

  async function renderGraphDbView(root) {
    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">SQLite FTS5 + Property Knowledge Graph (4,354 Nodes · 8,924 Edges)</div>
          <h1 class="page-title">CFA Knowledge Graph &amp; SQL Query Studio</h1>
          <p class="page-desc">Explore cross-topic links between <strong>Subjects → Modules → Technical Terms → Practice Questions &amp; Courseware</strong>, run full-text FTS5 searches, execute SQL queries, or export to Neo4j.</p>
        </div>
        <div class="header-actions">
          <a href="./downloads/cfa_neo4j_graph.cypher" class="btn">🕸 Export Neo4j (.cypher)</a>
          <button type="button" class="btn btn-primary" id="kg-open-colab-modal">☁ Colab GPU OCR Sync</button>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${UI.kgTab === 'graph' ? 'active' : ''}" data-kgtab="graph">🕸 Interactive Property Graph</button>
        <button type="button" class="subtab-btn ${UI.kgTab === 'search' ? 'active' : ''}" data-kgtab="search">🔍 Instant FTS5 Search</button>
        <button type="button" class="subtab-btn ${UI.kgTab === 'sql' ? 'active' : ''}" data-kgtab="sql">🗄 SQL Query Workbench</button>
      </div>

      <div id="kg-substage"></div>
    `;

    document.getElementById('kg-open-colab-modal')?.addEventListener('click', () => {
      document.getElementById('ios-modal-backdrop').classList.add('open');
    });

    root.querySelectorAll('[data-kgtab]').forEach(b => {
      b.addEventListener('click', () => {
        UI.kgTab = b.getAttribute('data-kgtab');
        render();
      });
    });

    const sub = document.getElementById('kg-substage');
    if (UI.kgTab === 'graph') await renderForceGraphSubstage(sub);
    else if (UI.kgTab === 'search') await renderFtsSearchSubstage(sub);
    else if (UI.kgTab === 'sql') await renderSqlWorkbenchSubstage(sub);
  }

  async function renderForceGraphSubstage(sub) {
    sub.innerHTML = `
      <div class="filter-bar">
        <label style="font-weight: 700; font-size: 13px;">Subgraph Focus:</label>
        <select class="select-input" id="kg-subj-sel">
          <option value="overview" ${UI.kgSubj === 'overview' ? 'selected' : ''}>Full CFA Level I Architecture (10 Subjects + 93 Modules)</option>
          ${SUBJECTS_LIST.map(s => `<option value="${s.code}" ${UI.kgSubj === s.code ? 'selected' : ''}>${s.en} (${s.zh}) — Modules, Terms, Docs &amp; Questions</option>`).join('')}
        </select>
        <span style="font-size: 12.5px; color: var(--text-muted);">Drag any node to rearrange · Click any node to inspect &amp; jump</span>
      </div>

      <div class="cbt-layout">
        <div class="graph-canvas-wrap">
          <div class="graph-legend">
            <span><i class="legend-dot" style="background:#1c5fd4;"></i>Subject</span>
            <span><i class="legend-dot" style="background:#168055;"></i>Module</span>
            <span><i class="legend-dot" style="background:#b87a14;"></i>Term (EN/中文)</span>
            <span><i class="legend-dot" style="background:#c83232;"></i>Question</span>
            <span><i class="legend-dot" style="background:#64748b;"></i>Courseware</span>
          </div>
          <canvas id="kg-canvas"></canvas>
        </div>

        <aside class="surface-panel" id="kg-node-inspector" style="margin-bottom: 0;">
          <div class="eyebrow">Node Inspector</div>
          <h3 style="margin: 4px 0 8px; font-size: 16px;">Select any node on the graph</h3>
          <p style="font-size: 13px; color: var(--text-secondary); margin: 0;">Click a Module, Technical Term, Courseware Deck, or Question node to inspect its properties and jump straight into Study Hub or Practice.</p>
        </aside>
      </div>
    `;

    document.getElementById('kg-subj-sel')?.addEventListener('change', e => {
      UI.kgSubj = e.target.value;
      renderForceGraphSubstage(sub);
    });

    let graphData = { nodes: [], edges: [] };
    if (DB.hasBackendApi) {
      const resp = await fetch(`./api/graph?subject=${encodeURIComponent(UI.kgSubj)}`);
      if (resp.ok) graphData = await resp.json();
    } else {
      const gb = await ensureGraphBundle();
      if (gb && gb.subgraphs && gb.subgraphs[UI.kgSubj]) graphData = gb.subgraphs[UI.kgSubj];
    }
    mountInteractiveCanvasGraph(document.getElementById('kg-canvas'), graphData);
  }

  function mountInteractiveCanvasGraph(canvas, data) {
    if (!canvas || !data.nodes) return;
    if (canvas._ro) canvas._ro.disconnect();
    let dpr = window.devicePixelRatio || 1;
    let W = 720;
    let H = 490;
    const ctx = canvas.getContext('2d');

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      const nw = Math.max(260, Math.round(rect.width || 720));
      const nh = Math.max(260, Math.round(rect.height || 490));
      if (nw !== W || nh !== H || canvas.width !== nw * dpr) {
        W = nw;
        H = nh;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return true;
      }
      return false;
    };
    syncCanvasSize();

    const COLORS = {
      Exam: '#0f172a',
      Subject: '#1c5fd4',
      Module: '#168055',
      Term: '#d9820f',
      Question: '#c83232',
      Document: '#64748b',
    };
    const RADII = { Exam: 16, Subject: 14, Module: 9.5, Term: 7.5, Question: 6.5, Document: 8 };

    const nodes = data.nodes.map((n, i) => {
      const angle = (i / Math.max(1, data.nodes.length)) * Math.PI * 2;
      const ring = n.type === 'Subject' || n.type === 'Exam' ? 40 : (n.type === 'Module' ? 130 : 200);
      return {
        ...n,
        x: W / 2 + Math.cos(angle) * ring + (Math.random() - 0.5) * 30,
        y: H / 2 + Math.sin(angle) * ring + (Math.random() - 0.5) * 30,
        vx: 0, vy: 0,
        r: RADII[n.type] || 7,
      };
    });
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const edges = data.edges
      .map(e => ({ s: nodeMap.get(e.source), t: nodeMap.get(e.target), rel: e.relation }))
      .filter(e => e.s && e.t);

    let dragNode = null;
    let simSteps = 180;

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (!document.body.contains(canvas)) {
          ro.disconnect();
          return;
        }
        if (syncCanvasSize()) {
          simSteps = Math.max(simSteps, 55);
        }
      });
      ro.observe(canvas);
      canvas._ro = ro;
    }

    function tick() {
      if (simSteps > 0 || dragNode) {
        if (simSteps > 0) simSteps--;
        // Repulsion
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i], b = nodes[j];
            let dx = b.x - a.x, dy = b.y - a.y;
            let d2 = dx * dx + dy * dy + 1;
            if (d2 < 16000) {
              const f = 520 / d2;
              a.vx -= dx * f; a.vy -= dy * f;
              b.vx += dx * f; b.vy += dy * f;
            }
          }
        }
        // Spring attraction
        for (const e of edges) {
          const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetLen = e.rel === 'HAS_MODULE' ? 95 : 75;
          const f = (dist - targetLen) * 0.018;
          const fx = (dx / dist) * f, fy = (dy / dist) * f;
          e.s.vx += fx; e.s.vy += fy;
          e.t.vx -= fx; e.t.vy -= fy;
        }
        // Center gravity
        for (const n of nodes) {
          if (n === dragNode) continue;
          n.vx += (W / 2 - n.x) * 0.004;
          n.vy += (H / 2 - n.y) * 0.004;
          n.vx *= 0.78; n.vy *= 0.78;
          n.x = Math.max(24, Math.min(W - 24, n.x + n.vx));
          n.y = Math.max(24, Math.min(H - 24, n.y + n.vy));
        }
      }
      draw();
      if (document.body.contains(canvas)) requestAnimationFrame(tick);
    }

    function draw() {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = isDark ? 'rgba(200,215,240,0.15)' : 'rgba(20,35,60,0.13)';
      ctx.lineWidth = 1;
      for (const e of edges) {
        ctx.beginPath();
        ctx.moveTo(e.s.x, e.s.y);
        ctx.lineTo(e.t.x, e.t.y);
        ctx.stroke();
      }

      ctx.font = '600 11px Plus Jakarta Sans, sans-serif';
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[n.type] || '#3b82f6';
        ctx.fill();
        if (UI.kgSelectedNode && UI.kgSelectedNode.id === n.id) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = isDark ? '#ffffff' : '#0f172a';
          ctx.stroke();
        }
        if (n.type !== 'Question' || nodes.length < 45) {
          const lbl = n.labelEn.length > 22 ? n.labelEn.slice(0, 21) + '…' : n.labelEn;
          ctx.fillStyle = isDark ? '#e2e8f0' : '#1e293b';
          ctx.fillText(lbl, n.x + n.r + 4, n.y + 3.5);
        }
      }
    }

    function pickNode(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if ((n.x - x) ** 2 + (n.y - y) ** 2 <= (n.r + 6) ** 2) return n;
      }
      return null;
    }

    canvas.addEventListener('pointerdown', e => {
      const hit = pickNode(e.clientX, e.clientY);
      if (hit) {
        dragNode = hit;
        UI.kgSelectedNode = hit;
        renderGraphNodeInspector(hit);
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (!dragNode) return;
      const r = canvas.getBoundingClientRect();
      dragNode.x = Math.max(20, Math.min(W - 20, e.clientX - r.left));
      dragNode.y = Math.max(20, Math.min(H - 20, e.clientY - r.top));
      simSteps = Math.max(simSteps, 20);
    });
    window.addEventListener('pointerup', () => { dragNode = null; });

    requestAnimationFrame(tick);
  }

  function renderGraphNodeInspector(n) {
    const box = document.getElementById('kg-node-inspector');
    if (!box) return;
    let actionBtn = '';
    if (n.type === 'Module') {
      actionBtn = `<button type="button" class="btn btn-primary btn-sm" id="insp-go-mod">📚 Open Module Slides (p.${n.meta?.startPage || 1})</button>`;
    } else if (n.type === 'Document') {
      actionBtn = `<button type="button" class="btn btn-primary btn-sm" id="insp-go-doc">📄 Open Deck (${n.meta?.pages || ''}p)</button>`;
    } else if (n.type === 'Term') {
      actionBtn = `<button type="button" class="btn btn-primary btn-sm" id="insp-go-term">🔤 Inspect Term &amp; Linked Qs</button>`;
    } else if (n.type === 'Question') {
      actionBtn = `<button type="button" class="btn btn-primary btn-sm" id="insp-go-q">📘 Practice This Question</button>`;
    } else if (n.type === 'Subject') {
      actionBtn = `<button type="button" class="btn btn-primary btn-sm" id="insp-go-subj">📚 Open Subject Study Hub</button>`;
    }

    box.innerHTML = `
      <div class="eyebrow">${escapeHtml(n.type)} Node</div>
      <h3 style="margin: 4px 0 6px; font-size: 16.5px;">${escapeHtml(n.labelEn)}</h3>
      ${n.labelZh ? `<div style="color: var(--gold); font-weight: 700; font-size: 14px; margin-bottom: 10px;">${escapeHtml(n.labelZh)}</div>` : ''}
      ${n.meta?.definitionZh ? `<p style="font-size: 13.5px; color: var(--text-secondary); margin: 0 0 12px;">${escapeHtml(n.meta.definitionZh)}</p>` : ''}
      <div style="margin-top: 12px;">${actionBtn}</div>
    `;

    document.getElementById('insp-go-mod')?.addEventListener('click', () => {
      initStudyHubDefaults(n.subject, n.id);
      switchView('hub');
    });
    document.getElementById('insp-go-doc')?.addEventListener('click', () => {
      UI.hubSubj = n.subject !== 'all' ? n.subject : 'quant';
      UI.hubDocId = n.meta.docId;
      UI.hubPage = 1;
      switchView('hub');
    });
    document.getElementById('insp-go-term')?.addEventListener('click', () => {
      openTermInspector(n.id.replace(/^term:/, ''));
    });
    document.getElementById('insp-go-q')?.addEventListener('click', () => {
      const qObj = DB.byId.get(n.meta?.qId);
      if (qObj) jumpToSingleQuestion(qObj);
    });
    document.getElementById('insp-go-subj')?.addEventListener('click', () => {
      initStudyHubDefaults(n.subject);
      switchView('hub');
    });
  }

  async function renderFtsSearchSubstage(sub) {
    sub.innerHTML = `
      <div class="surface-panel">
        <div class="filter-bar" style="margin-bottom: 14px;">
          <input type="search" class="text-input" id="fts-inp" style="flex: 1; min-width: 240px;" placeholder="Search across 4,860+ Modules, Terms (EN/中文), 1,900 Questions &amp; EOC/OCR Pages…" value="${escapeHtml(UI.ftsQuery)}" />
          <select class="select-input" id="fts-type-sel">
            <option value="all" ${UI.ftsType === 'all' ? 'selected' : ''}>All Entity Types</option>
            <option value="Module" ${UI.ftsType === 'Module' ? 'selected' : ''}>Modules</option>
            <option value="Term" ${UI.ftsType === 'Term' ? 'selected' : ''}>Bilingual Terms</option>
            <option value="Question" ${UI.ftsType === 'Question' ? 'selected' : ''}>Questions (1000-Q &amp; Mocks)</option>
            <option value="CoursePage" ${UI.ftsType === 'CoursePage' ? 'selected' : ''}>Courseware &amp; EOC Pages</option>
          </select>
          <button type="button" class="btn btn-primary" id="fts-go-btn">Search FTS5</button>
        </div>
        <div id="fts-results-host">Searching…</div>
      </div>
    `;

    const runFts = async () => {
      const qVal = document.getElementById('fts-inp').value.trim();
      const tVal = document.getElementById('fts-type-sel').value;
      UI.ftsQuery = qVal;
      UI.ftsType = tVal;
      const host = document.getElementById('fts-results-host');
      if (!qVal) { host.innerHTML = '<div style="color: var(--text-muted);">Type any English or Chinese finance term, formula, or topic above.</div>'; return; }
      let d = { results: [] };
      if (DB.hasBackendApi) {
        const r = await fetch(`./api/search?q=${encodeURIComponent(qVal)}&type=${encodeURIComponent(tVal)}`);
        if (r.ok) d = await r.json();
      } else {
        const termsLow = qVal.toLowerCase().split(/\s+/).filter(Boolean);
        const matchesAll = txt => termsLow.every(tok => txt.includes(tok));
        const res = [];
        if (tVal === 'all' || tVal === 'Term') {
          for (const v of DB.vocab) {
            const hay = `${v.termEn} ${v.termZh} ${v.definitionZh}`.toLowerCase();
            if (matchesAll(hay)) {
              res.push({ id: `term:${v.id}`, type: 'Term', subjectCode: v.subjectCode, title: `${v.termEn} · ${v.termZh}`, snippet: v.definitionZh });
              if (res.length >= 25) break;
            }
          }
        }
        if ((tVal === 'all' || tVal === 'Module') && DB.schedule) {
          for (const c of DB.schedule.curriculum) {
            for (const m of c.modules) {
              if (matchesAll(`${m.titleEn} ${m.titleOriginal} ${(m.subtopics||[]).join(' ')}`.toLowerCase())) {
                res.push({ id: m.id, type: 'Module', subjectCode: c.code, title: m.titleEn, snippet: `${c.en} · Slides p.${m.startPage}–${m.endPage}` });
              }
            }
          }
        }
        if (tVal === 'all' || tVal === 'Question') {
          for (const q of DB.byId.values()) {
            const stem = q.blocks.map(b => b.content || '').join(' ');
            if (matchesAll(`${stem} ${q.options.A} ${q.options.B} ${q.options.C}`.toLowerCase())) {
              res.push({ id: `q:${q.id}`, type: 'Question', subjectCode: q.subjectCode, title: `[${q.subjectEn}] ${q.source.toUpperCase()} #${q.num}`, snippet: stem.slice(0, 180) });
              if (res.length >= 35) break;
            }
          }
        }
        if (tVal === 'all' || tVal === 'CoursePage') {
          const ocrIdx = await ensureOcrIndex();
          for (const row of ocrIdx) {
            if (matchesAll(`${row[3]} ${row[4]}`.toLowerCase())) {
              res.push({ id: `page:${row[0]}:${row[1]}`, type: 'CoursePage', subjectCode: row[2], title: `${row[3]} — Page ${row[1]}`, snippet: row[4].slice(0, 200) });
              if (res.length >= 45) break;
            }
          }
        }
        d.results = res.slice(0, 45);
      }
      if (!d.results || !d.results.length) {
        host.innerHTML = '<div style="color: var(--text-muted);">No matches found.</div>';
        return;
      }
      host.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${d.results.map(item => `
            <button type="button" class="mod-nav-item fts-res-row" data-eid="${escapeHtml(item.id)}" data-etype="${escapeHtml(item.type)}" data-subj="${escapeHtml(item.subjectCode)}">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
                <strong>${escapeHtml(item.title)}</strong>
                <span class="badge badge-brand">${escapeHtml(item.type)}</span>
              </div>
              <div style="font-size: 12.5px; color: var(--text-secondary);">${escapeHtml(item.snippet || '').replace(/\[\[/g, '<mark>').replace(/\]\]/g, '</mark>')}</div>
            </button>
          `).join('')}
        </div>
      `;
      host.querySelectorAll('.fts-res-row').forEach(btn => {
        btn.addEventListener('click', () => {
          const eid = btn.getAttribute('data-eid');
          const et = btn.getAttribute('data-etype');
          const sc = btn.getAttribute('data-subj');
          if (et === 'Module') {
            initStudyHubDefaults(sc, eid);
            switchView('hub');
          } else if (et === 'Term') {
            openTermInspector(eid.replace(/^term:/, ''));
          } else if (et === 'Question') {
            const qObj = DB.byId.get(eid.replace(/^q:/, ''));
            if (qObj) jumpToSingleQuestion(qObj);
          } else if (et === 'CoursePage') {
            const parts = eid.split(':');
            if (parts.length >= 3) {
              UI.hubSubj = sc !== 'all' ? sc : 'quant';
              UI.hubDocId = parts[1];
              UI.hubPage = Number(parts[2]) || 1;
              switchView('hub');
            }
          }
        });
      });
    };

    document.getElementById('fts-go-btn')?.addEventListener('click', runFts);
    document.getElementById('fts-inp')?.addEventListener('keydown', e => { if (e.key === 'Enter') runFts(); });
    document.getElementById('fts-type-sel')?.addEventListener('change', runFts);
    await runFts();
  }

  async function renderSqlWorkbenchSubstage(sub) {
    const PRESETS = [
      {
        label: '1. Curriculum & Weight Summary',
        sql: "SELECT order_no, name_en AS subject, weight_2027, video_hours, lecture_pages, q1000_count FROM subjects ORDER BY order_no;"
      },
      {
        label: '2. Top 20 Most-Tested Financial Terms',
        sql: "SELECT t.term_en, t.term_zh, t.subject_code, COUNT(e.id) AS linked_questions\nFROM terms t\nJOIN kg_edges e ON e.source_id = ('term:' || t.id) AND e.relation = 'TESTED_IN'\nGROUP BY t.id\nORDER BY linked_questions DESC\nLIMIT 20;"
      },
      {
        label: '3. All 45 Courseware & Textbook PDFs',
        sql: "SELECT id, category, subject_code, title_en, page_count FROM documents ORDER BY category, subject_code;"
      },
      {
        label: '4. Graph Edge Statistics',
        sql: "SELECT relation, COUNT(*) AS edge_count FROM kg_edges GROUP BY relation ORDER BY edge_count DESC;"
      },
    ];

    sub.innerHTML = `
      <div class="surface-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Read-Only SQLite Query Workbench (<code>cfa_knowledge.db</code>)</h2>
            <div style="font-size: 12.5px; color: var(--text-secondary);">Tables: <code>subjects</code>, <code>modules</code>, <code>documents</code>, <code>terms</code>, <code>questions</code>, <code>ocr_pages</code>, <code>kg_nodes</code>, <code>kg_edges</code>, <code>search_fts</code></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="sql-run-btn">▶ Run SQL Query</button>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;">
          ${PRESETS.map((p, i) => `<button type="button" class="btn btn-sm sql-preset-btn" data-pidx="${i}">${escapeHtml(p.label)}</button>`).join('')}
        </div>

        <textarea class="sql-editor" id="sql-textarea" rows="5">${escapeHtml(UI.sqlQuery)}</textarea>
        <div id="sql-output-host" style="margin-top: 16px;"></div>
      </div>
    `;

    const execSql = async () => {
      UI.sqlQuery = document.getElementById('sql-textarea').value;
      const out = document.getElementById('sql-output-host');
      out.innerHTML = 'Executing…';
      let d = null;
      if (DB.hasBackendApi) {
        const r = await fetch('./api/sql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql: UI.sqlQuery }),
        });
        d = await r.json();
      } else {
        const gb = await ensureGraphBundle();
        const matchedIdx = PRESETS.findIndex(p => p.sql.trim() === UI.sqlQuery.trim());
        if (gb && gb.sqlPresets && matchedIdx >= 0) {
          d = { ...gb.sqlPresets[matchedIdx], count: gb.sqlPresets[matchedIdx].rows.length };
        } else if (gb && gb.sqlPresets) {
          d = { ...gb.sqlPresets[0], count: gb.sqlPresets[0].rows.length };
        } else {
          d = { error: 'Connect Python backend for custom ad-hoc SQL, or click one of the 4 preset analytics queries above.' };
        }
      }
      if (d.error) {
        out.innerHTML = `<div class="badge badge-danger" style="padding: 8px 12px;">SQL Error: ${escapeHtml(d.error)}</div>`;
        return;
      }
      out.innerHTML = `
        <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 6px;">Returned ${d.count} row(s):</div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr>${(d.columns || []).map(c => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
            <tbody>
              ${(d.rows || []).map(row => `<tr>${row.map(v => `<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    };

    sub.querySelectorAll('.sql-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = PRESETS[Number(btn.getAttribute('data-pidx'))];
        document.getElementById('sql-textarea').value = p.sql;
        execSql();
      });
    });
    document.getElementById('sql-run-btn')?.addEventListener('click', execSql);
    await execSql();
  }

  // ==========================================================================
  // Question Blocks & CBT Mock / Q1000 / Mistake Vault / Toolkit Renderers
  // ==========================================================================

  function renderQuestionBlocksHtml(blocks) {
    if (!blocks || !blocks.length) return '';
    let html = '';
    let openList = false;
    for (const b of blocks) {
      if (b.type === 'bullet') {
        if (!openList) { html += '<ul>'; openList = true; }
        html += `<li>${annotateText(b.content)}</li>`;
      } else {
        if (openList) { html += '</ul>'; openList = false; }
        if (b.type === 'table') {
          html += `<table class="q-exhibit-table"><tbody>${b.rows.map(r =>
            `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          ).join('')}</tbody></table>`;
        } else {
          html += `<p>${annotateText(b.content)}</p>`;
        }
      }
    }
    if (openList) html += '</ul>';
    return html;
  }

  function formatSeconds(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function startMockSession(mockObj) {
    clearInterval(UI.examTimerInterval);
    UI.reviewAttempt = null;
    State.activeExam = {
      mockId: mockObj.id,
      title: mockObj.title,
      qIds: mockObj.questions.map(q => q.id),
      durationSec: (mockObj.durationMinutes || 135) * 60,
      remainingSec: (mockObj.durationMinutes || 135) * 60,
      currentIndex: 0,
      answers: {},
      flagged: {},
      struck: {},
      paused: false,
      linkedDate: mockObj.linkedDate || null,
      isMasteryCheck: Boolean(mockObj.isMasteryCheck),
    };
    saveState();
    startExamClock();
    render();
  }

  function startExamClock() {
    clearInterval(UI.examTimerInterval);
    UI.examTimerInterval = setInterval(() => {
      const ex = State.activeExam;
      if (!ex || ex.paused) return;
      ex.remainingSec = Math.max(0, ex.remainingSec - 1);
      const timerEl = document.getElementById('cbt-live-timer');
      if (timerEl && !UI.examHideTimer) timerEl.textContent = formatSeconds(ex.remainingSec);
      if (ex.remainingSec === 0) submitActiveExam();
    }, 1000);
  }

  function selectExamOption(letter) {
    const ex = State.activeExam;
    if (!ex) return;
    ex.answers[ex.qIds[ex.currentIndex]] = letter;
    saveState();
    render();
  }

  function toggleExamFlag() {
    const ex = State.activeExam;
    if (!ex) return;
    const qid = ex.qIds[ex.currentIndex];
    ex.flagged[qid] = !ex.flagged[qid];
    saveState();
    render();
  }

  function stepExamQuestion(delta) {
    const ex = State.activeExam;
    if (!ex) return;
    const next = ex.currentIndex + delta;
    if (next >= 0 && next < ex.qIds.length) {
      ex.currentIndex = next;
      saveState();
      render();
    }
  }

  function recordQuestionAttempt(q, choice, isCorrect) {
    const prev = State.qHistory[q.id] || { attempts: 0, wrongCount: 0 };
    prev.choice = choice;
    prev.correct = isCorrect;
    prev.attempts += 1;
    if (!isCorrect) {
      prev.wrongCount += 1;
      delete State.masteredMistakes[q.id];
    }
    prev.ts = Date.now();
    State.qHistory[q.id] = prev;
  }

  function submitActiveExam() {
    const ex = State.activeExam;
    if (!ex) return;
    clearInterval(UI.examTimerInterval);
    let score = 0;
    const bySubj = {};
    const byMod = {};
    for (const qid of ex.qIds) {
      const q = DB.byId.get(qid);
      if (!q) continue;
      const choice = ex.answers[qid] || null;
      const ok = choice === q.answer;
      if (ok) score++;
      bySubj[q.subjectCode] = bySubj[q.subjectCode] || { en: q.subjectEn, zh: q.subjectZh, correct: 0, total: 0 };
      bySubj[q.subjectCode].total++;
      if (ok) bySubj[q.subjectCode].correct++;
      if (q.moduleId) {
        byMod[q.moduleId] = byMod[q.moduleId] || {
          id: q.moduleId,
          subjectCode: q.subjectCode,
          titleEn: q.moduleTitleEn || q.moduleId,
          correct: 0,
          total: 0,
        };
        byMod[q.moduleId].total++;
        if (ok) byMod[q.moduleId].correct++;
      }
      recordQuestionAttempt(q, choice || '—', ok);
    }
    const pct = Math.round((score / Math.max(1, ex.qIds.length)) * 100);
    if (ex.linkedDate) {
      State.dayMastery = State.dayMastery || {};
      State.dayMastery[ex.linkedDate] = { score, total: ex.qIds.length, pct, ts: Date.now() };
      State.completedDays[ex.linkedDate] = true;
      if (UI.justCheckedDate === ex.linkedDate) UI.justCheckedDate = null;
    }
    const attempt = {
      id: `att_${Date.now()}`,
      mockId: ex.mockId,
      title: ex.title,
      date: getTodayIso(),
      linkedDate: ex.linkedDate || null,
      isMasteryCheck: Boolean(ex.isMasteryCheck),
      score,
      total: ex.qIds.length,
      pct,
      elapsedSec: ex.durationSec - ex.remainingSec,
      qIds: ex.qIds,
      answers: ex.answers,
      bySubj,
      byMod,
    };
    State.mockAttempts.unshift(attempt);
    State.activeExam = null;
    UI.reviewAttempt = attempt;
    UI.reviewIndex = 0;
    saveState();
    render();
  }

  function renderMocksView(root) {
    if (State.activeExam && DB.byId.size > 0) {
      if (!UI.examTimerInterval) startExamClock();
      renderActiveCbtExam(root);
      return;
    }
    if (UI.reviewAttempt && DB.byId.size > 0) {
      renderMockReviewReport(root);
      return;
    }

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">Prometric Computer-Based Testing (CBT) Simulator</div>
          <h1 class="page-title">CFA Level I Mock Exam Center</h1>
          <p class="page-desc">5 complete official-style Mock Exams (<strong>10 sessions × 90 MCQs = 900 questions</strong>), plus custom weekend/commute timed sprints. Tip: Switch <strong>Technical Term Annotations → Pure EN</strong> in the sidebar for strict exam-day simulation.</p>
        </div>
      </div>

      <section class="surface-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Custom Timed Quiz &amp; Weekend 1.5h Drill Generator</h2>
            <div style="font-size: 13px; color: var(--text-secondary);">Ideal for your Saturday/Sunday 1.5-hour review window (90 seconds per MCQ).</div>
          </div>
          <span class="badge badge-brand">1.5m / Question Pace</span>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 10px;">
          <button type="button" class="btn btn-primary quick-mock-btn" data-cnt="25" data-sess="all">⚡ 25-Q Weekend Drill (38m)</button>
          <button type="button" class="btn quick-mock-btn" data-cnt="45" data-sess="1">Half Session 1 · 45 Qs (68m)</button>
          <button type="button" class="btn quick-mock-btn" data-cnt="45" data-sess="2">Half Session 2 · 45 Qs (68m)</button>
          <button type="button" class="btn quick-mock-btn" data-cnt="90" data-sess="all">🎲 Randomized Full 90-Q Session (135m)</button>
        </div>
      </section>

      <section style="margin-bottom: 26px;">
        <div class="panel-head">
          <h2 class="panel-title">5 Full Official-Style Mock Exams (Sessions 1 &amp; 2)</h2>
          <span class="badge badge-gold">10 Sessions · 900 MCQs</span>
        </div>
        <div class="mock-grid">
          ${DB.mocks.map(m => {
            const lastAtt = State.mockAttempts.find(a => a.mockId === m.id);
            return `
              <div class="mock-card">
                <div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                    <span class="badge badge-brand">Mock ${m.mockNo} · Session ${m.session}</span>
                    <span class="mono" style="font-size: 12px; color: var(--text-muted);">90 MCQs · 135m</span>
                  </div>
                  <div style="font-weight: 700; font-size: 16.5px; margin-bottom: 6px;">${escapeHtml(m.title)}</div>
                  <div style="font-size: 13px; color: var(--text-secondary);">
                    ${m.session === 1
                      ? 'Session 1: Ethical & Professional Standards, Quantitative Methods, Economics, FSA & Corporate Issuers.'
                      : 'Session 2: Equity Investments, Fixed Income, Derivatives, Alternative Investments & Portfolio Management.'}
                  </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 12px; border-top: 1px solid var(--border-subtle);">
                  ${lastAtt
                    ? `<span class="badge ${lastAtt.pct >= 70 ? 'badge-success' : 'badge-danger'}">Last: ${lastAtt.score}/${lastAtt.total} (${lastAtt.pct}%)</span>`
                    : `<span style="font-size: 12px; color: var(--text-muted);">Unattempted</span>`
                  }
                  <div style="display: flex; gap: 6px;">
                    ${lastAtt ? `<button type="button" class="btn btn-sm btn-view-att" data-att="${lastAtt.id}">Review</button>` : ''}
                    <button type="button" class="btn btn-primary btn-sm btn-start-mock" data-mid="${m.id}">${lastAtt ? 'Retake' : 'Launch CBT →'}</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    root.querySelectorAll('.btn-start-mock').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = DB.mocks.find(x => x.id === btn.getAttribute('data-mid'));
        if (m) startMockSession(m);
      });
    });
    root.querySelectorAll('.quick-mock-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cnt = Number(btn.getAttribute('data-cnt'));
        const sess = btn.getAttribute('data-sess');
        const pool = [...DB.q1000, ...DB.mocks.flatMap(m => m.questions)].filter(q => sess === 'all' ? true : String(q.session) === sess);
        const picked = pool.slice().sort(() => Math.random() - 0.5).slice(0, cnt);
        startMockSession({
          id: `custom_${Date.now()}`,
          title: `Custom Timed CBT Session (${cnt} MCQs · ${sess === 'all' ? 'All Topics' : 'Session ' + sess})`,
          durationMinutes: Math.round(cnt * 1.5),
          questions: picked,
        });
      });
    });
    root.querySelectorAll('.btn-view-att').forEach(btn => {
      btn.addEventListener('click', () => {
        const att = State.mockAttempts.find(a => a.id === btn.getAttribute('data-att'));
        if (att) { UI.reviewAttempt = att; UI.reviewIndex = 0; render(); }
      });
    });
  }

  function renderActiveCbtExam(root) {
    const ex = State.activeExam;
    const qid = ex.qIds[ex.currentIndex];
    const q = DB.byId.get(qid);
    const chosen = ex.answers[qid] || null;
    const isFlagged = Boolean(ex.flagged[qid]);
    const isSaved = Boolean(State.bookmarks[qid]);
    const struckMap = ex.struck[qid] || {};

    const matrixIndices = ex.qIds.map((id, idx) => ({ id, idx })).filter(({ id }) => {
      if (UI.examMatrixFilter === 'unanswered') return !ex.answers[id];
      if (UI.examMatrixFilter === 'flagged') return Boolean(ex.flagged[id]);
      return true;
    });

    root.innerHTML = `
      <div class="cbt-bar">
        <div>
          <div style="font-size: 12px; opacity: 0.8;">Prometric CBT Simulation · Answered ${Object.keys(ex.answers).length}/${ex.qIds.length}</div>
          <div style="font-weight: 700; font-size: 15px;">${escapeHtml(ex.title)}</div>
        </div>
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
          <span class="cbt-timer" id="cbt-live-timer">${UI.examHideTimer ? '••:••' : formatSeconds(ex.remainingSec)}</span>
          <button type="button" class="btn btn-sm" id="cbt-pause-btn">${ex.paused ? '▶ Resume' : '⏸ Pause'}</button>
          <button type="button" class="btn btn-sm" id="cbt-hide-timer-btn">${UI.examHideTimer ? 'Show' : 'Hide'}</button>
          <button type="button" class="btn btn-sm ${UI.duoSplitCalc && window.innerWidth >= 640 ? 'btn-primary' : ''}" id="cbt-calc-btn">🧮 ${window.innerWidth >= 640 ? (UI.duoSplitCalc ? 'Split BA II+ On' : 'Split BA II+') : 'BA II+'}</button>
          <button type="button" class="btn btn-primary btn-sm" id="cbt-submit-btn">Submit Section</button>
        </div>
      </div>

      <div class="cbt-layout ${UI.duoSplitCalc && window.innerWidth >= 640 ? 'duo-split-calc' : ''}">
        <div class="question-stage">
          <div class="q-meta-bar">
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <span class="mono" style="font-weight: 700;">Question ${ex.currentIndex + 1} of ${ex.qIds.length}</span>
              <span class="badge badge-brand">${escapeHtml(q.subjectEn)}</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn btn-sm ${isFlagged ? 'btn-primary' : ''}" id="cbt-flag-btn">🚩 ${isFlagged ? 'Flagged' : 'Flag'}</button>
              <button type="button" class="btn btn-sm" id="cbt-save-btn">${isSaved ? '★ Saved' : '☆ Save'}</button>
            </div>
          </div>

          <div class="q-stem">${renderQuestionBlocksHtml(q.blocks)}</div>

          <div class="options-stack">
            ${['A', 'B', 'C'].map(l => `
              <div class="option-row">
                <button type="button" class="option-btn ${chosen === l ? 'selected' : ''} ${struckMap[l] ? 'struck' : ''}" data-opt="${l}">
                  <span class="opt-letter">${l}</span>
                  <span>${annotateText(q.options[l], true)}</span>
                </button>
                <button type="button" class="strike-btn ${struckMap[l] ? 'active' : ''}" data-strike="${l}" title="Strikeout distractor">✕</button>
              </div>
            `).join('')}
          </div>

          <div class="q-nav-footer">
            <button type="button" class="btn" id="cbt-prev-btn" ${ex.currentIndex === 0 ? 'disabled' : ''}>← Previous</button>
            <span style="font-size: 12px; color: var(--text-muted);">Shortcuts: A / B / C select · F flag · ← / → navigate</span>
            <button type="button" class="btn btn-primary" id="cbt-next-btn">${ex.currentIndex === ex.qIds.length - 1 ? 'Submit Section →' : 'Next →'}</button>
          </div>
        </div>

        <aside class="q-matrix-panel">
          <div class="duo-pane-tabs">
            <button type="button" class="duo-pane-tab ${!UI.duoSplitCalc ? 'active' : ''}" id="cbt-pane-nav">🧭 Navigator</button>
            <button type="button" class="duo-pane-tab ${UI.duoSplitCalc ? 'active' : ''}" id="cbt-pane-calc">🧮 BA II+</button>
            <button type="button" class="btn btn-sm" id="cbt-save-exit-btn" style="font-size: 11px; padding: 3px 7px; margin-left: auto;">Save &amp; Exit</button>
          </div>
          ${UI.duoSplitCalc && window.innerWidth >= 640 ? `
            <div id="cbt-docked-calc-host" style="margin-top: 10px;"></div>
          ` : `
            <div style="display: flex; gap: 4px; margin-top: 10px;">
              <button type="button" class="btn btn-sm mat-flt ${UI.examMatrixFilter === 'all' ? 'btn-primary' : ''}" data-mf="all" style="flex:1; padding:4px;">All</button>
              <button type="button" class="btn btn-sm mat-flt ${UI.examMatrixFilter === 'unanswered' ? 'btn-primary' : ''}" data-mf="unanswered" style="flex:1; padding:4px;">Open</button>
              <button type="button" class="btn btn-sm mat-flt ${UI.examMatrixFilter === 'flagged' ? 'btn-primary' : ''}" data-mf="flagged" style="flex:1; padding:4px;">🚩</button>
            </div>
            <div class="q-matrix-grid">
              ${matrixIndices.map(({ id, idx }) => `
                <button type="button" class="q-cell-btn ${idx === ex.currentIndex ? 'current' : ''} ${ex.answers[id] ? 'answered' : ''} ${ex.flagged[id] ? 'flagged' : ''}" data-jump="${idx}">${idx + 1}</button>
              `).join('')}
            </div>
          `}
        </aside>
      </div>
    `;

    if (UI.duoSplitCalc && window.innerWidth >= 640 && window.BAIIPlus) {
      window.BAIIPlus.mountCompactCalculator(document.getElementById('cbt-docked-calc-host'));
    }
    document.getElementById('cbt-pane-nav')?.addEventListener('click', () => { UI.duoSplitCalc = false; render(); });
    document.getElementById('cbt-pane-calc')?.addEventListener('click', () => {
      if (window.innerWidth >= 640) { UI.duoSplitCalc = true; render(); }
      else { document.getElementById('calc-modal-backdrop').classList.add('open'); renderCalculatorModal(); }
    });
    document.getElementById('cbt-pause-btn')?.addEventListener('click', () => { ex.paused = !ex.paused; saveState(); render(); });
    document.getElementById('cbt-hide-timer-btn')?.addEventListener('click', () => { UI.examHideTimer = !UI.examHideTimer; render(); });
    document.getElementById('cbt-calc-btn')?.addEventListener('click', () => {
      if (window.innerWidth >= 640) { UI.duoSplitCalc = !UI.duoSplitCalc; render(); }
      else { document.getElementById('calc-modal-backdrop').classList.add('open'); renderCalculatorModal(); }
    });
    document.getElementById('cbt-submit-btn')?.addEventListener('click', () => {
      const unans = ex.qIds.length - Object.keys(ex.answers).length;
      if (confirm(unans > 0 ? `${unans} question(s) unanswered. Grade section now?` : 'Submit and grade this CBT session?')) submitActiveExam();
    });
    document.getElementById('cbt-save-exit-btn')?.addEventListener('click', () => {
      clearInterval(UI.examTimerInterval);
      UI.examTimerInterval = null;
      ex.paused = true;
      saveState();
      switchView('schedule');
    });
    document.getElementById('cbt-flag-btn')?.addEventListener('click', toggleExamFlag);
    document.getElementById('cbt-save-btn')?.addEventListener('click', () => { State.bookmarks[qid] = !State.bookmarks[qid]; saveState(); render(); });
    root.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => selectExamOption(b.getAttribute('data-opt'))));
    root.querySelectorAll('[data-strike]').forEach(b => b.addEventListener('click', () => {
      const l = b.getAttribute('data-strike');
      ex.struck[qid] = ex.struck[qid] || {};
      ex.struck[qid][l] = !ex.struck[qid][l];
      saveState();
      render();
    }));
    document.getElementById('cbt-prev-btn')?.addEventListener('click', () => stepExamQuestion(-1));
    document.getElementById('cbt-next-btn')?.addEventListener('click', () => {
      if (ex.currentIndex === ex.qIds.length - 1) document.getElementById('cbt-submit-btn')?.click();
      else stepExamQuestion(1);
    });
    root.querySelectorAll('.mat-flt').forEach(b => b.addEventListener('click', () => { UI.examMatrixFilter = b.getAttribute('data-mf'); render(); }));
    root.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => { ex.currentIndex = Number(b.getAttribute('data-jump')); saveState(); render(); }));
  }

  function renderMockReviewReport(root) {
    const att = UI.reviewAttempt;
    const q = DB.byId.get(att.qIds[UI.reviewIndex]);
    const userAns = att.answers[q.id] || null;
    const modEntries = Object.values(att.byMod || {});

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">${att.isMasteryCheck ? '🎯 Post-Task &amp; Section Mastery Diagnostic' : 'CBT Diagnostic Score Report &amp; Official Solutions'}</div>
          <h1 class="page-title">${escapeHtml(att.title)} — ${att.score}/${att.total} (${att.pct}%)</h1>
          <p class="page-desc">Elapsed: ${formatSeconds(att.elapsedSec || 0)} · ${att.pct >= 75 ? '✓ Strong Mastery (≥75%)! Ready for the next section.' : (att.pct >= 55 ? 'Solidifying (55–74%) — review missed explanations below.' : '⚠ Below mastery target (<55%) — missed questions synced to Mistake Vault; review section slides.')}</p>
        </div>
        <div class="header-actions">
          ${att.isMasteryCheck || att.linkedDate ? `<button type="button" class="btn btn-primary" id="btn-back-plan">📅 Back to Study Plan</button>` : ''}
          <button type="button" class="btn" id="btn-back-mocks">← Mock &amp; Quiz Center</button>
        </div>
      </div>

      ${modEntries.length > 0 ? `
        <section class="surface-panel">
          <div class="panel-head">
            <h2 class="panel-title">Section-by-Section Mastery Diagnostic (${modEntries.length} Section${modEntries.length === 1 ? '' : 's'})</h2>
            <span class="badge ${att.pct >= 75 ? 'badge-success' : (att.pct >= 55 ? 'badge-gold' : 'badge-danger')}">Overall: ${att.pct}%</span>
          </div>
          <div class="sec-mastery-grid">
            ${modEntries.map(m => {
              const mpct = Math.round((m.correct / Math.max(1, m.total)) * 100);
              const tier = mpct >= 75 ? 'mastered' : (mpct >= 55 ? 'progress' : 'weak');
              const bcls = mpct >= 75 ? 'badge-success' : (mpct >= 55 ? 'badge-gold' : 'badge-danger');
              const lbl = mpct >= 75 ? '✓ Mastered' : (mpct >= 55 ? 'Reviewing' : '⚠ Re-study');
              return `
                <div class="sec-mastery-card tier-${tier}">
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                    <span class="mono" style="font-size:13px; font-weight:700;">${m.correct}/${m.total} (${mpct}%)</span>
                    <span class="badge ${bcls}" style="font-size:11px;">${lbl}</span>
                  </div>
                  <div style="font-weight:700; font-size:13px; margin-bottom:8px;">${escapeHtml(m.titleEn)}</div>
                  <button type="button" class="btn btn-sm rev-jump-mod-btn" data-subj="${escapeHtml(m.subjectCode)}" data-mod="${escapeHtml(m.id)}" style="width:100%; padding:4px 8px; font-size:11.5px;">📚 Open Section Slides →</button>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : `
        <section class="surface-panel">
          <div class="panel-head"><h2 class="panel-title">Topic Breakdown</h2></div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px;">
            ${Object.entries(att.bySubj || {}).map(([code, s]) => {
              const spct = Math.round((s.correct / s.total) * 100);
              return `
                <div style="padding: 12px 14px; border-radius: 8px; border: 1px solid var(--border-subtle); background: var(--bg-subtle);">
                  <div style="font-weight: 700; font-size: 13.5px;">${escapeHtml(s.en)}</div>
                  <div class="mono" style="font-size: 18px; font-weight: 700; color: ${spct >= 70 ? 'var(--success)' : 'var(--danger)'};">${s.correct}/${s.total} (${spct}%)</div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `}

      <div class="cbt-layout">
        <div class="question-stage">
          <div class="q-meta-bar">
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <span class="mono" style="font-weight: 700;">Q${UI.reviewIndex + 1} / ${att.qIds.length}</span>
              <span class="badge badge-brand">${escapeHtml(q.subjectEn)}</span>
              ${q.moduleTitleEn ? `<span class="badge">${escapeHtml(q.moduleTitleEn)}</span>` : ''}
              <span class="badge ${userAns === q.answer ? 'badge-success' : 'badge-danger'}">
                ${userAns === q.answer ? `✓ Correct (${q.answer})` : `✕ Selected: ${userAns || 'None'} · Correct: ${q.answer}`}
              </span>
            </div>
            <button type="button" class="btn btn-sm" id="rev-hub-btn">📚 Open Section in Study Hub</button>
          </div>
          <div class="q-stem">${renderQuestionBlocksHtml(q.blocks)}</div>
          <div class="options-stack">
            ${['A', 'B', 'C'].map(l => `
              <div class="option-btn ${l === q.answer ? 'correct' : (userAns === l ? 'wrong' : '')}" style="cursor: default;">
                <span class="opt-letter">${l}</span>
                <span>${annotateText(q.options[l], true)}</span>
              </div>
            `).join('')}
          </div>
          <div class="solution-box">
            <div class="solution-header"><strong>Official CFA Solution Explanation (Answer: ${q.answer})</strong></div>
            <div class="solution-img-frame"><img src="./${escapeHtml(q.solutionImg)}" alt="Official Solution" loading="lazy" /></div>
          </div>
          <div class="q-nav-footer">
            <button type="button" class="btn" id="rev-prev-btn" ${UI.reviewIndex === 0 ? 'disabled' : ''}>← Prev</button>
            <button type="button" class="btn btn-primary" id="rev-next-btn" ${UI.reviewIndex === att.qIds.length - 1 ? 'disabled' : ''}>Next →</button>
          </div>
        </div>
        <aside class="q-matrix-panel">
          <strong style="font-size: 13.5px;">Question Matrix</strong>
          <div class="q-matrix-grid">
            ${att.qIds.map((id, idx) => {
              const iq = DB.byId.get(id);
              const ok = iq && att.answers[id] === iq.answer;
              return `<button type="button" class="q-cell-btn ${idx === UI.reviewIndex ? 'current' : ''} ${ok ? 'res-ok' : 'res-err'}" data-rjump="${idx}">${idx + 1}</button>`;
            }).join('')}
          </div>
        </aside>
      </div>
    `;

    document.getElementById('btn-back-plan')?.addEventListener('click', () => { UI.reviewAttempt = null; switchView('schedule'); });
    document.getElementById('btn-back-mocks')?.addEventListener('click', () => { UI.reviewAttempt = null; render(); });
    document.getElementById('rev-hub-btn')?.addEventListener('click', () => { initStudyHubDefaults(q.subjectCode, q.moduleId); switchView('hub'); });
    root.querySelectorAll('.rev-jump-mod-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        UI.reviewAttempt = null;
        initStudyHubDefaults(btn.getAttribute('data-subj'), btn.getAttribute('data-mod'));
        switchView('hub');
      });
    });
    document.getElementById('rev-prev-btn')?.addEventListener('click', () => { if (UI.reviewIndex > 0) { UI.reviewIndex--; render(); } });
    document.getElementById('rev-next-btn')?.addEventListener('click', () => { if (UI.reviewIndex < att.qIds.length - 1) { UI.reviewIndex++; render(); } });
    root.querySelectorAll('[data-rjump]').forEach(b => b.addEventListener('click', () => { UI.reviewIndex = Number(b.getAttribute('data-rjump')); render(); }));
  }

  // ==========================================================================
  // VIEW 4 & 5: 96-SECTION 1000-Q BANK & MISTAKE VAULT
  // ==========================================================================

  function renderQ1000View(root) {
    const activeSubjSpec = DB.schedule?.curriculum.find(c => c.code === UI.qSubj) || null;
    const subjModules = activeSubjSpec ? activeSubjSpec.modules : [];
    if (UI.qModId !== 'all' && activeSubjSpec && !subjModules.some(m => m.id === UI.qModId)) {
      UI.qModId = 'all';
    }
    const effMods = UI.qModId !== 'all' ? new Set(expandEffectiveModIds([UI.qModId])) : null;

    const filtered = DB.q1000.filter(q => {
      if (UI.qSubj !== 'all' && q.subjectCode !== UI.qSubj) return false;
      if (effMods && !effMods.has(q.moduleId)) return false;
      const h = State.qHistory[q.id];
      if (UI.qFilter === 'unseen' && h) return false;
      if (UI.qFilter === 'wrong' && (!h || h.correct)) return false;
      if (UI.qFilter === 'saved' && !State.bookmarks[q.id]) return false;
      if (UI.qSearch) {
        const needle = UI.qSearch.toLowerCase();
        const hay = `${q.moduleTitleEn || ''} ${q.blocks.map(b => b.content || (b.rows || []).join(' ')).join(' ')} ${q.options.A} ${q.options.B} ${q.options.C}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (UI.qIndex >= filtered.length) UI.qIndex = 0;
    const q = filtered[UI.qIndex] || null;
    const selectedModObj = UI.qModId !== 'all' ? DB.modById.get(UI.qModId) : null;

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">96-Section Curriculum Question Bank · Sequential Module Order</div>
          <h1 class="page-title">Section-by-Section Practice &amp; Mastery</h1>
          <p class="page-desc">Every question is mapped to its exact <strong>Learning Module / Section</strong>. Pick any chapter you just studied to practice untimed or take a timed <strong>Section Mastery Check</strong>.</p>
        </div>
        <div class="header-actions">
          ${selectedModObj ? `
            <button type="button" class="btn btn-primary" id="btn-launch-sec-check">
              🎯 Check Mastery: ${escapeHtml(selectedModObj.titleEn.split(':')[0])}
            </button>
          ` : (activeSubjSpec ? `
            <button type="button" class="btn btn-primary" id="btn-launch-subj-check">
              🎯 ${escapeHtml(activeSubjSpec.en)} Mastery Quiz (15 Qs)
            </button>
          ` : '')}
          <button type="button" class="btn ${UI.qInstantReveal ? 'btn-primary' : ''}" id="btn-toggle-study-mode">
            ${UI.qInstantReveal ? '👁 Instant Solution ON' : '✍ Answer First'}
          </button>
        </div>
      </div>

      <div class="filter-bar">
        <select class="select-input" id="q1000-subj-sel" style="font-weight:700;">
          <option value="all" ${UI.qSubj === 'all' ? 'selected' : ''}>All 10 Subjects (${DB.q1000.length} Qs)</option>
          ${SUBJECTS_LIST.map(s => {
            const cnt = DB.q1000.filter(x => x.subjectCode === s.code).length;
            const done = DB.q1000.filter(x => x.subjectCode === s.code && State.qHistory[x.id]).length;
            return `<option value="${s.code}" ${UI.qSubj === s.code ? 'selected' : ''}>${s.en} (${done}/${cnt})</option>`;
          }).join('')}
        </select>

        ${subjModules.length > 0 ? `
          <select class="select-input" id="q1000-mod-sel" style="max-width: 340px;">
            <option value="all" ${UI.qModId === 'all' ? 'selected' : ''}>All ${subjModules.length} Sections in ${escapeHtml(activeSubjSpec.en)}</option>
            ${subjModules.map(m => {
              const ms = getModuleMastery(m.id);
              const pctTxt = ms.pct !== null ? ` · ${ms.pct}%` : '';
              return `<option value="${m.id}" ${UI.qModId === m.id ? 'selected' : ''}>${escapeHtml(m.titleEn)} (${ms.done}/${ms.total}Q${pctTxt})</option>`;
            }).join('')}
          </select>
        ` : ''}

        <select class="select-input" id="q1000-flt-sel">
          <option value="all" ${UI.qFilter === 'all' ? 'selected' : ''}>All Questions</option>
          <option value="unseen" ${UI.qFilter === 'unseen' ? 'selected' : ''}>Unattempted Only</option>
          <option value="wrong" ${UI.qFilter === 'wrong' ? 'selected' : ''}>Missed Last Attempt</option>
          <option value="saved" ${UI.qFilter === 'saved' ? 'selected' : ''}>★ Saved Bookmarks</option>
        </select>
        <input type="search" class="text-input" id="q1000-search-inp" placeholder="Filter keyword (e.g. LIFO, OAS, GIPS)…" value="${escapeHtml(UI.qSearch)}" />
        ${subjModules.length > 0 ? `
          <button type="button" class="btn btn-sm" id="btn-toggle-sec-strip">${UI.showSecStrip ? '▲ Hide Sections' : `▼ Show ${subjModules.length} Sections`}</button>
        ` : ''}
      </div>

      ${subjModules.length > 0 && UI.showSecStrip ? `
        <section class="surface-panel" style="padding: 14px 16px; margin-bottom: 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
            <strong style="font-size:13.5px;">${escapeHtml(activeSubjSpec.en)} — Select a Section to Practice or Test Mastery:</strong>
            ${UI.qModId !== 'all' ? `<button type="button" class="btn btn-sm" id="btn-clear-mod-flt" style="padding:3px 9px; font-size:11.5px;">Show All ${subjModules.length} Sections</button>` : ''}
          </div>
          <div class="sec-strip-scroll">
            ${subjModules.map(m => {
              const ms = getModuleMastery(m.id);
              const barW = ms.total > 0 ? Math.round((ms.done / ms.total) * 100) : 0;
              const isAct = UI.qModId === m.id;
              return `
                <button type="button" class="sec-pill-card tier-${ms.tier} ${isAct ? 'active' : ''}" data-qmod="${m.id}">
                  <div style="display:flex; justify-content:space-between; align-items:center; width:100%; gap:6px;">
                    <span class="mono" style="font-size:11px; color:var(--brand); font-weight:700;">${ms.done}/${ms.total} Qs</span>
                    <span class="badge ${ms.badgeCls}" style="font-size:10px; padding:1px 6px;">${escapeHtml(ms.statusText)}</span>
                  </div>
                  <div class="sec-pill-title">${escapeHtml(m.titleEn)}</div>
                  <div class="sec-prog-track" style="width:100%;"><div class="sec-prog-fill" style="width:${barW}%;"></div></div>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      ${!q ? `<div class="surface-panel"><h2 class="panel-title">No matching questions in this filter</h2><p class="page-desc">Try switching "Unattempted Only" back to "All Questions" or picking another section above.</p></div>` : renderSinglePracticeCardHtml(q, filtered)}
    `;

    bindSinglePracticeEvents(root, q, filtered);
    document.getElementById('btn-toggle-study-mode')?.addEventListener('click', () => { UI.qInstantReveal = !UI.qInstantReveal; render(); });
    document.getElementById('btn-toggle-sec-strip')?.addEventListener('click', () => { UI.showSecStrip = !UI.showSecStrip; render(); });
    document.getElementById('btn-clear-mod-flt')?.addEventListener('click', () => { UI.qModId = 'all'; UI.qIndex = 0; render(); });
    document.getElementById('q1000-subj-sel')?.addEventListener('change', e => { UI.qSubj = e.target.value; UI.qModId = 'all'; UI.qIndex = 0; render(); });
    document.getElementById('q1000-mod-sel')?.addEventListener('change', e => { UI.qModId = e.target.value; UI.qIndex = 0; render(); });
    root.querySelectorAll('[data-qmod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mid = btn.getAttribute('data-qmod');
        UI.qModId = UI.qModId === mid ? 'all' : mid;
        UI.qIndex = 0;
        render();
      });
    });
    document.getElementById('btn-launch-sec-check')?.addEventListener('click', () => {
      if (!selectedModObj) return;
      launchMasteryQuiz({
        title: `Section Mastery Check · ${selectedModObj.titleEn}`,
        moduleIds: [selectedModObj.id],
        subjectCode: selectedModObj.subjectCode,
        targetCount: 10,
      });
    });
    document.getElementById('btn-launch-subj-check')?.addEventListener('click', () => {
      if (!activeSubjSpec) return;
      launchMasteryQuiz({
        title: `${activeSubjSpec.en} Topic Mastery Check`,
        moduleIds: activeSubjSpec.modules.map(m => m.id),
        subjectCode: activeSubjSpec.code,
        targetCount: 15,
      });
    });
    document.getElementById('q1000-flt-sel')?.addEventListener('change', e => { UI.qFilter = e.target.value; UI.qIndex = 0; render(); });
    document.getElementById('q1000-search-inp')?.addEventListener('input', e => {
      UI.qSearch = e.target.value; UI.qIndex = 0; render();
      const inp = document.getElementById('q1000-search-inp');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
  }

  function renderSinglePracticeCardHtml(q, list) {
    const chosen = UI.qTempChoice[q.id] || State.qHistory[q.id]?.choice || null;
    const showSol = UI.qInstantReveal || Boolean(UI.qRevealed[q.id]);
    const struck = UI.qStruck[q.id] || {};
    const isSaved = Boolean(State.bookmarks[q.id]);

    return `
      <div class="cbt-layout ${UI.duoSplitCalc && window.innerWidth >= 640 ? 'duo-split-calc' : ''}">
        <div class="question-stage">
          <div class="q-meta-bar">
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <span class="mono" style="font-weight: 700;">Q${UI.qIndex + 1}/${list.length} <span style="color:var(--text-muted); font-weight:500;">(#${q.num})</span></span>
              <span class="badge badge-brand">${escapeHtml(q.subjectEn)}</span>
              ${q.moduleTitleEn ? `<span class="badge badge-gold" title="Curriculum Section">${escapeHtml(q.moduleTitleEn)}</span>` : ''}
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button type="button" class="btn btn-sm" id="prac-hub-btn">📚 Section Slides</button>
              <button type="button" class="btn btn-sm ${UI.duoSplitCalc && window.innerWidth >= 640 ? 'btn-primary' : ''}" id="prac-calc-btn">🧮 ${window.innerWidth >= 640 ? (UI.duoSplitCalc ? 'Split BA II+ On' : 'Split BA II+') : 'BA II+'}</button>
              <button type="button" class="btn btn-sm" id="prac-save-btn">${isSaved ? '★ Saved' : '☆ Save'}</button>
            </div>
          </div>

          <div class="q-stem">${renderQuestionBlocksHtml(q.blocks)}</div>

          <div class="options-stack">
            ${['A', 'B', 'C'].map(l => {
              let cls = showSol ? (l === q.answer ? 'correct' : (chosen === l ? 'wrong' : '')) : (chosen === l ? 'selected' : '');
              if (struck[l]) cls += ' struck';
              return `
                <div class="option-row">
                  <button type="button" class="option-btn ${cls}" data-popt="${l}">
                    <span class="opt-letter">${l}</span>
                    <span>${annotateText(q.options[l], true)}</span>
                  </button>
                  <button type="button" class="strike-btn ${struck[l] ? 'active' : ''}" data-pstrike="${l}">✕</button>
                </div>
              `;
            }).join('')}
          </div>

          <div class="q-nav-footer">
            <button type="button" class="btn" id="prac-prev-btn" ${UI.qIndex === 0 ? 'disabled' : ''}>← Prev</button>
            <button type="button" class="btn" id="prac-reveal-btn">${showSol ? 'Hide Solution' : 'Reveal Official Solution'}</button>
            <button type="button" class="btn btn-primary" id="prac-next-btn" ${UI.qIndex >= list.length - 1 ? 'disabled' : ''}>Next →</button>
          </div>

          ${showSol ? `
            <div class="solution-box">
              <div class="solution-header"><span class="badge badge-success">Official CFA Solution · Correct Answer: ${q.answer}</span></div>
              <div class="solution-img-frame"><img src="./${escapeHtml(q.solutionImg)}" alt="Official CFA Solution" loading="lazy" /></div>
              <div style="margin-top: 12px;">
                <textarea class="text-input" id="prac-note-inp" rows="2" style="width: 100%;" placeholder="Add personal study note or formula reminder…">${escapeHtml(State.notes[q.id] || '')}</textarea>
              </div>
            </div>
          ` : ''}
        </div>

        <aside class="q-matrix-panel">
          <div class="duo-pane-tabs">
            <button type="button" class="duo-pane-tab ${!UI.duoSplitCalc ? 'active' : ''}" id="prac-pane-nav">🧭 Navigator (${list.length})</button>
            <button type="button" class="duo-pane-tab ${UI.duoSplitCalc ? 'active' : ''}" id="prac-pane-calc">🧮 BA II+</button>
          </div>
          ${UI.duoSplitCalc && window.innerWidth >= 640 ? `
            <div id="prac-docked-calc-host" style="margin-top: 10px;"></div>
          ` : `
            <div class="q-matrix-grid">
              ${list.slice(0, 160).map((item, idx) => {
                const h = State.qHistory[item.id];
                return `<button type="button" class="q-cell-btn ${idx === UI.qIndex ? 'current' : ''} ${h ? (h.correct ? 'res-ok' : 'res-err') : ''}" data-pjump="${idx}">${idx + 1}</button>`;
              }).join('')}
            </div>
          `}
        </aside>
      </div>
    `;
  }

  function bindSinglePracticeEvents(root, q, list) {
    if (!q) return;
    if (UI.duoSplitCalc && window.innerWidth >= 640 && window.BAIIPlus) {
      window.BAIIPlus.mountCompactCalculator(document.getElementById('prac-docked-calc-host'));
    }
    document.getElementById('prac-pane-nav')?.addEventListener('click', () => { UI.duoSplitCalc = false; render(); });
    document.getElementById('prac-pane-calc')?.addEventListener('click', () => {
      if (window.innerWidth >= 640) { UI.duoSplitCalc = true; render(); }
      else { document.getElementById('calc-modal-backdrop').classList.add('open'); renderCalculatorModal(); }
    });
    document.getElementById('prac-hub-btn')?.addEventListener('click', () => { initStudyHubDefaults(q.subjectCode, q.moduleId); switchView('hub'); });
    document.getElementById('prac-calc-btn')?.addEventListener('click', () => {
      if (window.innerWidth >= 640) { UI.duoSplitCalc = !UI.duoSplitCalc; render(); }
      else { document.getElementById('calc-modal-backdrop').classList.add('open'); renderCalculatorModal(); }
    });
    document.getElementById('prac-save-btn')?.addEventListener('click', () => { State.bookmarks[q.id] = !State.bookmarks[q.id]; saveState(); render(); });
    root.querySelectorAll('[data-popt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const l = btn.getAttribute('data-popt');
        UI.qTempChoice[q.id] = l;
        UI.qRevealed[q.id] = true;
        recordQuestionAttempt(q, l, l === q.answer);
        saveState();
        render();
      });
    });
    root.querySelectorAll('[data-pstrike]').forEach(btn => {
      btn.addEventListener('click', () => {
        const l = btn.getAttribute('data-pstrike');
        UI.qStruck[q.id] = UI.qStruck[q.id] || {};
        UI.qStruck[q.id][l] = !UI.qStruck[q.id][l];
        render();
      });
    });
    document.getElementById('prac-reveal-btn')?.addEventListener('click', () => { UI.qRevealed[q.id] = !UI.qRevealed[q.id]; render(); });
    document.getElementById('prac-prev-btn')?.addEventListener('click', () => { if (UI.qIndex > 0) { UI.qIndex--; render(); } });
    document.getElementById('prac-next-btn')?.addEventListener('click', () => { if (UI.qIndex < list.length - 1) { UI.qIndex++; render(); } });
    document.getElementById('prac-note-inp')?.addEventListener('change', e => { State.notes[q.id] = e.target.value; saveState(); });
    root.querySelectorAll('[data-pjump]').forEach(b => b.addEventListener('click', () => { UI.qIndex = Number(b.getAttribute('data-pjump')); render(); }));
  }

  function renderMistakesView(root) {
    const mistakeIds = getActiveMistakeIds();
    const savedIds = Object.keys(State.bookmarks).filter(id => State.bookmarks[id] && DB.byId.has(id));
    const items = (UI.mTab === 'mistakes' ? mistakeIds : savedIds)
      .map(id => DB.byId.get(id))
      .filter(q => q && (UI.mSubj === 'all' || q.subjectCode === UI.mSubj));

    if (UI.qIndex >= items.length) UI.qIndex = 0;
    const curQ = items[UI.qIndex] || null;

    root.innerHTML = (window.Coach ? window.Coach.chronicBannerHtml() : '') + `
      <div class="page-header">
        <div>
          <div class="eyebrow">Weekend Review &amp; Weak-LOS Elimination</div>
          <h1 class="page-title">Mistake Vault &amp; Saved Bookmarks</h1>
          <p class="page-desc">Missed questions from both the 1000-Q Bank and all 5 CBT Mock Exams automatically sync here for weekend spaced review.</p>
        </div>
        ${items.length > 0 ? `<button type="button" class="btn btn-primary" id="btn-blitz-mistakes">⚡ Launch Timed Re-Drill (${Math.min(25, items.length)} Qs)</button>` : ''}
      </div>

      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-bottom: 16px;">
        <div class="subtabs" style="margin-bottom: 0;">
          <button type="button" class="subtab-btn ${UI.mTab === 'mistakes' ? 'active' : ''}" data-mtab="mistakes">Active Mistakes (${mistakeIds.length})</button>
          <button type="button" class="subtab-btn ${UI.mTab === 'saved' ? 'active' : ''}" data-mtab="saved">★ Saved (${savedIds.length})</button>
        </div>
        <div style="display: flex; gap: 8px;">
          <select class="select-input" id="m-subj-sel">
            <option value="all" ${UI.mSubj === 'all' ? 'selected' : ''}>All Topics (${items.length})</option>
            ${SUBJECTS_LIST.map(s => `<option value="${s.code}" ${UI.mSubj === s.code ? 'selected' : ''}>${s.en}</option>`).join('')}
          </select>
          ${curQ && UI.mTab === 'mistakes' ? `<button type="button" class="btn btn-sm" id="btn-graduate-mistake">✓ Archive as Mastered</button>` : ''}
        </div>
      </div>

      ${!curQ ? `<div class="surface-panel"><h2 class="panel-title">${UI.mTab === 'mistakes' ? 'Mistake Vault Clear!' : 'No Saved Bookmarks Yet'}</h2><p class="page-desc">Any missed or starred questions during practice or mocks will appear here automatically.</p></div>` : renderSinglePracticeCardHtml(curQ, items)}
    `;

    root.querySelectorAll('[data-mtab]').forEach(b => b.addEventListener('click', () => { UI.mTab = b.getAttribute('data-mtab'); UI.qIndex = 0; render(); }));
    document.getElementById('m-subj-sel')?.addEventListener('change', e => { UI.mSubj = e.target.value; UI.qIndex = 0; render(); });
    document.getElementById('btn-graduate-mistake')?.addEventListener('click', () => { if (curQ) { State.masteredMistakes[curQ.id] = true; saveState(); render(); } });
    document.getElementById('btn-blitz-mistakes')?.addEventListener('click', () => {
      const sub = items.slice(0, 25);
      startMockSession({ id: `blitz_${Date.now()}`, title: `Mistake Vault Re-Drill (${sub.length} MCQs)`, durationMinutes: Math.max(10, Math.round(sub.length * 1.5)), questions: sub });
      switchView('mocks');
    });
    bindSinglePracticeEvents(root, curQ, items);
  }

  // ==========================================================================
  // VIEW 7: FLASHCARDS (2,303 TERMS) & TOOLKIT
  // ==========================================================================

  function renderToolkitView(root) {
    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">Bilingual Glossary, High-Frequency Takeaways &amp; Financial Worksheet</div>
          <h1 class="page-title">Flashcards &amp; Exam Toolkit</h1>
          <p class="page-desc">Master all <strong>${DB.vocab.length.toLocaleString()} bilingual financial terms</strong>, 88 high-frequency concept cards, and TI BA II Plus TVM / Cash Flow worksheets.</p>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${UI.tkTab === 'vocab' ? 'active' : ''}" data-tktab="vocab">🔤 Bilingual Flashcards (${DB.vocab.length})</button>
        <button type="button" class="subtab-btn ${UI.tkTab === 'top100' ? 'active' : ''}" data-tktab="top100">⚡ High-Frequency 100 (${DB.top100.length})</button>
        <button type="button" class="subtab-btn ${UI.tkTab === 'calc' ? 'active' : ''}" data-tktab="calc">🧮 TI BA II Plus</button>
      </div>

      <div id="toolkit-substage"></div>
    `;

    root.querySelectorAll('[data-tktab]').forEach(b => b.addEventListener('click', () => { UI.tkTab = b.getAttribute('data-tktab'); render(); }));
    const sub = document.getElementById('toolkit-substage');

    if (UI.tkTab === 'vocab') {
      const filtered = DB.vocab.filter(v => {
        if (UI.vocSubj !== 'all' && v.subjectCode !== UI.vocSubj) return false;
        if (UI.vocSearch && !`${v.termEn} ${v.termZh} ${v.definitionZh}`.toLowerCase().includes(UI.vocSearch.toLowerCase())) return false;
        return true;
      });
      if (UI.vocIndex >= filtered.length) UI.vocIndex = 0;
      const card = filtered[UI.vocIndex] || null;
      sub.innerHTML = `
        <div class="filter-bar">
          <select class="select-input" id="voc-subj-sel">
            <option value="all" ${UI.vocSubj === 'all' ? 'selected' : ''}>All Topics (${DB.vocab.length} terms)</option>
            ${SUBJECTS_LIST.map(s => `<option value="${s.code}" ${UI.vocSubj === s.code ? 'selected' : ''}>${s.en}</option>`).join('')}
          </select>
          <input type="search" class="text-input" id="voc-search-inp" placeholder="Search English or Chinese term…" value="${escapeHtml(UI.vocSearch)}" />
          <button type="button" class="btn btn-sm" id="voc-shuffle-btn">🔀 Shuffle</button>
        </div>
        ${!card ? `<div class="surface-panel">No terms match.</div>` : `
          <div class="flashcard-stage">
            <div class="flashcard-box" id="voc-flip-card">
              <div style="display: flex; gap: 8px; margin-bottom: 8px;">
                <span class="badge badge-brand">${escapeHtml(card.subjectEn)}</span>
                <span class="mono" style="font-size: 12px; color: var(--text-muted);">${UI.vocIndex + 1}/${filtered.length}</span>
              </div>
              <div class="fc-term-en">${escapeHtml(card.termEn)}</div>
              ${UI.vocFlipped ? `
                <div class="fc-term-zh">${escapeHtml(card.termZh)}</div>
                <div class="fc-def-zh">${escapeHtml(card.definitionZh)}</div>
              ` : `<div style="font-size: 13px; color: var(--text-muted); margin-top: 10px;">Tap card to reveal Chinese translation &amp; definition</div>`}
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 14px;">
              <button type="button" class="btn" id="voc-prev-btn" ${UI.vocIndex === 0 ? 'disabled' : ''}>← Prev</button>
              <button type="button" class="btn ${State.masteredVocab[card.id] ? 'btn-primary' : ''}" id="voc-master-btn">${State.masteredVocab[card.id] ? '✓ Mastered' : 'Mark Mastered'}</button>
              <button type="button" class="btn btn-primary" id="voc-next-btn" ${UI.vocIndex >= filtered.length - 1 ? 'disabled' : ''}>Next →</button>
            </div>
          </div>
        `}
      `;
      document.getElementById('voc-subj-sel')?.addEventListener('change', e => { UI.vocSubj = e.target.value; UI.vocIndex = 0; UI.vocFlipped = false; render(); });
      document.getElementById('voc-search-inp')?.addEventListener('input', e => {
        UI.vocSearch = e.target.value; UI.vocIndex = 0; render();
        const inp = document.getElementById('voc-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      document.getElementById('voc-shuffle-btn')?.addEventListener('click', () => { if (filtered.length) { UI.vocIndex = Math.floor(Math.random() * filtered.length); UI.vocFlipped = false; render(); } });
      document.getElementById('voc-flip-card')?.addEventListener('click', () => { UI.vocFlipped = !UI.vocFlipped; render(); });
      document.getElementById('voc-prev-btn')?.addEventListener('click', () => { if (UI.vocIndex > 0) { UI.vocIndex--; UI.vocFlipped = false; render(); } });
      document.getElementById('voc-next-btn')?.addEventListener('click', () => { if (UI.vocIndex < filtered.length - 1) { UI.vocIndex++; UI.vocFlipped = false; render(); } });
      document.getElementById('voc-master-btn')?.addEventListener('click', () => { if (card) { State.masteredVocab[card.id] = !State.masteredVocab[card.id]; saveState(); render(); } });
    } else if (UI.tkTab === 'top100') {
      const filtered = DB.top100.filter(k => (UI.kpSubj === 'all' || k.subjectCode === UI.kpSubj) && (!UI.kpSearch || `${k.title} ${k.content}`.toLowerCase().includes(UI.kpSearch.toLowerCase())));
      sub.innerHTML = `
        <div class="filter-bar">
          <select class="select-input" id="kp-subj-sel">
            <option value="all" ${UI.kpSubj === 'all' ? 'selected' : ''}>All 10 Subjects</option>
            ${SUBJECTS_LIST.map(s => `<option value="${s.code}" ${UI.kpSubj === s.code ? 'selected' : ''}>${s.en}</option>`).join('')}
          </select>
          <input type="search" class="text-input" id="kp-search-inp" placeholder="Filter concept…" value="${escapeHtml(UI.kpSearch)}" />
        </div>
        <div class="concept-grid">
          ${filtered.map(k => `
            <article class="concept-card">
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                <span class="badge badge-brand">${escapeHtml(k.subjectEn)}</span>
                <span class="mono" style="font-size: 12px; color: var(--text-muted);">#${k.num}</span>
              </div>
              <h3 style="margin: 0 0 8px; font-size: 16px;">${annotateText(k.title)}</h3>
              <div style="font-size: 13.5px; color: var(--text-secondary); white-space: pre-line;">${annotateText(k.content)}</div>
            </article>
          `).join('')}
        </div>
      `;
      document.getElementById('kp-subj-sel')?.addEventListener('change', e => { UI.kpSubj = e.target.value; render(); });
      document.getElementById('kp-search-inp')?.addEventListener('input', e => {
        UI.kpSearch = e.target.value; render();
        const inp = document.getElementById('kp-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
    } else {
      sub.innerHTML = `
        <div class="surface-panel" style="max-width: 440px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <strong style="font-size:14px;">TI BA II Plus Professional</strong>
            <button type="button" class="btn btn-primary btn-sm" id="tk-open-full-lab">⤢ Open Full Drill Lab</button>
          </div>
          <div id="inline-calc-host"></div>
        </div>
      `;
      if (window.BAIIPlus) window.BAIIPlus.mountCompactCalculator(document.getElementById('inline-calc-host'));
      document.getElementById('tk-open-full-lab')?.addEventListener('click', () => switchView('calculator'));
    }
  }

  // ==========================================================================
  // TI BA II Plus Calculator (44-Key Hardware Emulator + Guided Drill Lab)
  // ==========================================================================

  function renderCalculatorLabView(root) {
    if (window.BAIIPlus) {
      window.BAIIPlus.mountFullCalculatorLab(root, annotateText);
    } else {
      root.innerHTML = `<div class="surface-panel"><h2 class="panel-title">Loading TI BA II Plus Module…</h2></div>`;
    }
  }

  function renderCalculatorModal() {
    renderCalculatorInto(document.getElementById('calc-body-root'));
  }

  function solveTVM(target, vals) {
    const N = Number(vals.N), r = Number(vals.IY) / 100, PV = Number(vals.PV), PMT = Number(vals.PMT), FV = Number(vals.FV), type = vals.bgn ? 1 : 0;
    const f = (n, i, pv, pmt, fv) => Math.abs(i) < 1e-10 ? pv + pmt * n + fv : pv * Math.pow(1 + i, n) + pmt * (1 + i * type) * ((Math.pow(1 + i, n) - 1) / i) + fv;
    if (target === 'FV') return Math.abs(r) < 1e-10 ? -(PV + PMT * N) : -(PV * Math.pow(1 + r, N) + PMT * (1 + r * type) * ((Math.pow(1 + r, N) - 1) / r));
    if (target === 'PV') return Math.abs(r) < 1e-10 ? -(FV + PMT * N) : -(FV + PMT * (1 + r * type) * ((Math.pow(1 + r, N) - 1) / r)) / Math.pow(1 + r, N);
    if (target === 'PMT') return Math.abs(r) < 1e-10 ? -(PV + FV) / N : -(PV * Math.pow(1 + r, N) + FV) / ((1 + r * type) * ((Math.pow(1 + r, N) - 1) / r));
    if (target === 'N') {
      let g = Math.max(1, N || 10);
      for (let k = 0; k < 100; k++) {
        const y = f(g, r, PV, PMT, FV), dy = (f(g + 1e-5, r, PV, PMT, FV) - y) / 1e-5;
        if (Math.abs(dy) < 1e-12) break;
        const nx = g - y / dy;
        if (Math.abs(nx - g) < 1e-8) return nx;
        g = nx;
      }
      return g;
    }
    if (target === 'IY') {
      let g = 0.05;
      for (let k = 0; k < 120; k++) {
        const y = f(N, g, PV, PMT, FV), dy = (f(N, g + 1e-6, PV, PMT, FV) - y) / 1e-6;
        if (Math.abs(dy) < 1e-12) break;
        const nx = g - y / dy;
        if (Math.abs(nx - g) < 1e-9) return nx * 100;
        g = Math.max(-0.99, nx);
      }
      return g * 100;
    }
    return 0;
  }

  function renderCalculatorInto(host) {
    if (!host) return;
    if (UI.calcMode === 'emulator' && window.BAIIPlus) {
      window.BAIIPlus.mountCompactCalculator(host);
      return;
    }
    if (UI.calcMode === 'tvm') {
      const t = UI.tvm;
      host.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <span style="font-size: 12px; color: var(--text-secondary);">Cash outflows negative (e.g. PV = -950).</span>
          <button type="button" class="btn btn-sm" id="tvm-mode-btn">${t.bgn ? 'BGN Mode' : 'END Mode'}</button>
        </div>
        <div class="tvm-grid">
          ${[['N', 'N', t.N], ['IY', 'I/Y %', t.IY], ['PV', 'PV', t.PV], ['PMT', 'PMT', t.PMT], ['FV', 'FV', t.FV]].map(([k, lbl, v]) => `
            <div class="tvm-field"><span class="tvm-label">${lbl}</span><input type="number" step="any" class="tvm-input" data-tvminp="${k}" value="${v}" /></div>
            <button type="button" class="btn btn-primary btn-sm" data-cpt="${k}">CPT ${lbl}</button>
          `).join('')}
        </div>
        <div class="calc-result-banner">${escapeHtml(t.lastResult)}</div>
      `;
      host.querySelectorAll('[data-tvminp]').forEach(inp => inp.addEventListener('input', () => { t[inp.getAttribute('data-tvminp')] = inp.value; }));
      document.getElementById('tvm-mode-btn')?.addEventListener('click', () => { t.bgn = !t.bgn; renderCalculatorInto(host); });
      host.querySelectorAll('[data-cpt]').forEach(btn => btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-cpt');
        const res = solveTVM(target, t);
        if (Number.isFinite(res)) {
          t[target] = Math.round(res * 10000) / 10000;
          t.lastResult = `CPT ${target === 'IY' ? 'I/Y' : target} = ${t[target]}`;
        }
        renderCalculatorInto(host);
      }));
    } else {
      const cf = UI.cf;
      host.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
          <div class="tvm-field"><span class="tvm-label">I %</span><input type="number" step="any" class="tvm-input" id="cf-i-inp" value="${cf.I}" /></div>
          <div class="tvm-field"><span class="tvm-label">CF0</span><input type="number" step="any" class="tvm-input" id="cf-0-inp" value="${cf.cf0}" /></div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${cf.flows.map((row, idx) => `
            <div style="display: grid; grid-template-columns: 1fr 110px; gap: 8px;">
              <div class="tvm-field"><span class="tvm-label">C0${idx + 1}</span><input type="number" step="any" class="tvm-input" data-cfc="${idx}" value="${row.c}" /></div>
              <div class="tvm-field"><span class="tvm-label">F0${idx + 1}</span><input type="number" min="1" step="1" class="tvm-input" data-cff="${idx}" value="${row.f}" /></div>
            </div>
          `).join('')}
        </div>
        <div style="display: flex; gap: 8px; margin-top: 12px;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-cpt-npv" style="flex:1;">CPT NPV</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-cpt-irr" style="flex:1;">CPT IRR</button>
        </div>
        <div class="calc-result-banner">${escapeHtml(cf.lastResult)}</div>
      `;
      document.getElementById('cf-i-inp')?.addEventListener('input', e => { cf.I = e.target.value; });
      document.getElementById('cf-0-inp')?.addEventListener('input', e => { cf.cf0 = e.target.value; });
      host.querySelectorAll('[data-cfc]').forEach(inp => inp.addEventListener('input', () => { cf.flows[Number(inp.getAttribute('data-cfc'))].c = Number(inp.value); }));
      host.querySelectorAll('[data-cff]').forEach(inp => inp.addEventListener('input', () => { cf.flows[Number(inp.getAttribute('data-cff'))].f = Math.max(1, parseInt(inp.value || '1', 10)); }));
      const expand = () => {
        const s = [Number(cf.cf0)];
        for (const r of cf.flows) for (let k = 0; k < Math.max(1, parseInt(r.f || 1, 10)); k++) s.push(Number(r.c) || 0);
        while (s.length > 1 && s[s.length - 1] === 0) s.pop();
        return s;
      };
      const npvAt = (st, rate) => st.reduce((acc, v, t) => acc + v / Math.pow(1 + rate, t), 0);
      document.getElementById('btn-cpt-npv')?.addEventListener('click', () => {
        cf.lastResult = `NPV (@ ${cf.I}%) = ${(Math.round(npvAt(expand(), Number(cf.I) / 100) * 10000) / 10000).toLocaleString()}`;
        renderCalculatorInto(host);
      });
      document.getElementById('btn-cpt-irr')?.addEventListener('click', () => {
        const st = expand();
        let r = 0.1;
        for (let i = 0; i < 150; i++) {
          const y = npvAt(st, r), dy = (npvAt(st, r + 1e-6) - y) / 1e-6;
          if (Math.abs(dy) < 1e-12) break;
          const nx = r - y / dy;
          if (Math.abs(nx - r) < 1e-9) { r = nx; break; }
          r = Math.max(-0.95, nx);
        }
        cf.lastResult = `IRR = ${(Math.round(r * 100 * 10000) / 10000)}%`;
        renderCalculatorInto(host);
      });
    }
  }

  window.CFAApp = {
    getSectionQuestions,
    renderQuestionBlocksHtml,
    listModules() {
      const m = new Map();
      for (const q of DB.q1000 || []) {
        if (!q.moduleId) continue;
        const e = m.get(q.moduleId) || { id: q.moduleId, subjectCode: q.subjectCode, title: q.moduleTitleEn || q.moduleId, count: 0 };
        e.count++; m.set(q.moduleId, e);
      }
      return [...m.values()];
    },
  };

  document.addEventListener('DOMContentLoaded', init);
})();
