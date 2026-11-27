/* ==========================================================================
   Texas Instruments BA II Plus / BA II Plus Professional — Hardware-Accurate
   Key-for-Key Financial Calculator Engine & Interactive CFA Keystroke Lab
   ========================================================================== */

(function (global) {
  'use strict';

  const CALC_STORAGE_KEY = 'cfa_ba2plus_register_state_v1';

  // Exact 44-key physical layout of TI BA II Plus / BA II Plus Professional
  // 9 rows x 5 columns; '=' at Row 8 Col 5 spans Rows 8-9 Col 5 (BA II Plus Pro style)
  const KEYPAD_LAYOUT = [
    // Row 1
    { id: 'CPT', primary: 'CPT', sec: 'QUIT', kind: 'func', row: 1, col: 1 },
    { id: 'ENTER', primary: 'ENTER', sec: 'SET', kind: 'func', row: 1, col: 2 },
    { id: 'UP', primary: '↑', sec: 'DEL', kind: 'func', row: 1, col: 3 },
    { id: 'DOWN', primary: '↓', sec: 'INS', kind: 'func', row: 1, col: 4 },
    { id: 'ONOFF', primary: 'ON/OFF', sec: '', kind: 'power', row: 1, col: 5 },

    // Row 2
    { id: '2ND', primary: '2ND', sec: '', kind: 'second', row: 2, col: 1 },
    { id: 'CF', primary: 'CF', sec: '', kind: 'func', row: 2, col: 2 },
    { id: 'NPV', primary: 'NPV', sec: '', kind: 'func', row: 2, col: 3 },
    { id: 'IRR', primary: 'IRR', sec: '', kind: 'func', row: 2, col: 4 },
    { id: 'BACK', primary: '→', sec: '', kind: 'func', row: 2, col: 5 },

    // Row 3 — Iconic White/Ivory TVM Row
    { id: 'N', primary: 'N', sec: '×P/Y', kind: 'tvm', row: 3, col: 1 },
    { id: 'IY', primary: 'I/Y', sec: 'P/Y', kind: 'tvm', row: 3, col: 2 },
    { id: 'PV', primary: 'PV', sec: 'AMORT', kind: 'tvm', row: 3, col: 3 },
    { id: 'PMT', primary: 'PMT', sec: 'BGN', kind: 'tvm', row: 3, col: 4 },
    { id: 'FV', primary: 'FV', sec: 'CLR TVM', kind: 'tvm', row: 3, col: 5 },

    // Row 4
    { id: 'PCT', primary: '%', sec: 'K', kind: 'math', row: 4, col: 1 },
    { id: 'SQRT', primary: '√x', sec: '', kind: 'math', row: 4, col: 2 },
    { id: 'SQ', primary: 'x²', sec: '', kind: 'math', row: 4, col: 3 },
    { id: 'INVX', primary: '1/x', sec: '', kind: 'math', row: 4, col: 4 },
    { id: 'DIV', primary: '÷', sec: 'RAND', kind: 'op', row: 4, col: 5 },

    // Row 5
    { id: 'INV', primary: 'INV', sec: 'HYP', kind: 'math', row: 5, col: 1 },
    { id: 'LPAREN', primary: '(', sec: 'SIN', kind: 'math', row: 5, col: 2 },
    { id: 'RPAREN', primary: ')', sec: 'COS', kind: 'math', row: 5, col: 3 },
    { id: 'YX', primary: 'yˣ', sec: 'TAN', kind: 'math', row: 5, col: 4 },
    { id: 'MUL', primary: '×', sec: 'x!', kind: 'op', row: 5, col: 5 },

    // Row 6
    { id: 'LN', primary: 'LN', sec: 'eˣ', kind: 'math', row: 6, col: 1 },
    { id: '7', primary: '7', sec: 'DATA', kind: 'num', row: 6, col: 2 },
    { id: '8', primary: '8', sec: 'STAT', kind: 'num', row: 6, col: 3 },
    { id: '9', primary: '9', sec: 'BOND', kind: 'num', row: 6, col: 4 },
    { id: 'SUB', primary: '−', sec: 'nPr', kind: 'op', row: 6, col: 5 },

    // Row 7
    { id: 'STO', primary: 'STO', sec: 'ROUND', kind: 'math', row: 7, col: 1 },
    { id: '4', primary: '4', sec: 'DEPR', kind: 'num', row: 7, col: 2 },
    { id: '5', primary: '5', sec: 'Δ%', kind: 'num', row: 7, col: 3 },
    { id: '6', primary: '6', sec: 'BRKEVN', kind: 'num', row: 7, col: 4 },
    { id: 'ADD', primary: '+', sec: 'nCr', kind: 'op', row: 7, col: 5 },

    // Row 8
    { id: 'RCL', primary: 'RCL', sec: '', kind: 'math', row: 8, col: 1 },
    { id: '1', primary: '1', sec: 'DATE', kind: 'num', row: 8, col: 2 },
    { id: '2', primary: '2', sec: 'ICONV', kind: 'num', row: 8, col: 3 },
    { id: '3', primary: '3', sec: 'PROFIT', kind: 'num', row: 8, col: 4 },
    { id: 'EQ', primary: '=', sec: 'ANS', kind: 'eq', row: 8, col: 5, rowSpan: 2 },

    // Row 9 (Cols 1-4; Col 5 occupied by tall '=' key)
    { id: 'CEC', primary: 'CE|C', sec: 'CLR WORK', kind: 'clear', row: 9, col: 1 },
    { id: '0', primary: '0', sec: 'MEM', kind: 'num', row: 9, col: 2 },
    { id: 'DOT', primary: '.', sec: 'FORMAT', kind: 'num', row: 9, col: 3 },
    { id: 'SIGN', primary: '+|−', sec: 'RESET', kind: 'num', row: 9, col: 4 },
  ];

  const GUIDED_DRILLS = [
    {
      id: 'setup',
      badge: 'Exam Setup',
      title: '1. Prometric Exam-Day Setup (DEC = 9 Floating & AOS)',
      problem: 'Configure your TI BA II Plus so intermediate rounding never costs you a point: set floating decimal precision (DEC = 9) and Algebraic Operating System (AOS: 2 + 3 × 4 = 14).',
      expected: '2 + 3 × 4 = 14',
      stepsNote: '[2ND] [FORMAT] → 9 [ENTER] → [2ND] [QUIT] → verify 2 + 3 × 4 =',
      keys: ['2ND', 'DOT', '9', 'ENTER', '2ND', 'CPT', 'CEC', '2', 'ADD', '3', 'MUL', '4', 'EQ'],
    },
    {
      id: 'bond_pv',
      badge: 'Fixed Income · TVM',
      title: '2. Semi-Annual Coupon Bond Pricing (Clean Price)',
      problem: 'A 5-year $1,000 par corporate bond pays a 6% annual coupon semi-annually (PMT = 30, N = 10 periods). If the market Yield to Maturity (YTM) is 8% compounded semi-annually (I/Y = 4% per period), compute the bond price.',
      expected: 'PV = * -918.8910',
      stepsNote: '[2ND] [CLR TVM] → 10 [N] → 4 [I/Y] → 30 [PMT] → 1000 [FV] → [CPT] [PV]',
      keys: ['2ND', 'FV', '1', '0', 'N', '4', 'IY', '3', '0', 'PMT', '1', '0', '0', '0', 'FV', 'CPT', 'PV'],
    },
    {
      id: 'bgn_annuity',
      badge: 'Quant · Annuity Due',
      title: '3. Retirement Lease / Annuity Due (BGN Mode)',
      problem: 'An investor contributes $5,000 at the BEGINNING of each year for 20 years earning 7% annually. Compute the Future Value at t = 20, then return to END mode.',
      expected: 'FV = * 219,325.88',
      stepsNote: '[2ND] [CLR TVM] → [2ND] [BGN] [2ND] [SET] [2ND] [QUIT] → 20 [N] → 7 [I/Y] → 5000 [+|−] [PMT] → 0 [PV] → [CPT] [FV]',
      keys: [
        '2ND', 'FV',
        '2ND', 'PMT', '2ND', 'ENTER', '2ND', 'CPT',
        '2', '0', 'N', '7', 'IY', '0', 'PV',
        '5', '0', '0', '0', 'SIGN', 'PMT',
        'CPT', 'FV'
      ],
    },
    {
      id: 'cf_npv_irr',
      badge: 'Corporate Issuers · CF',
      title: '4. Uneven Cash Flows — NPV, NFV & IRR',
      problem: 'A project requires an initial outlay CF0 = -$1,000, followed by $300/yr for 2 years (C01 = 300, F01 = 2) and $650 in Year 3 (C02 = 650, F02 = 1). With cost of capital I = 10%, compute NPV and IRR.',
      expected: 'NPV = 9.0158 · IRR = 10.4472%',
      stepsNote: '[CF] [2ND] [CLR WORK] → 1000 [+|−] [ENTER] ↓ 300 [ENTER] ↓ 2 [ENTER] ↓ 650 [ENTER] → [NPV] 10 [ENTER] ↓ [CPT] → [IRR] [CPT]',
      keys: [
        'CF', '2ND', 'CEC',
        '1', '0', '0', '0', 'SIGN', 'ENTER',
        'DOWN', '3', '0', '0', 'ENTER',
        'DOWN', '2', 'ENTER',
        'DOWN', '6', '5', '0', 'ENTER',
        'NPV', '1', '0', 'ENTER', 'DOWN', 'CPT',
        'IRR', 'CPT'
      ],
    },
    {
      id: 'iconv_ear',
      badge: 'Quant · ICONV',
      title: '5. Nominal APR to Effective Annual Rate (EAR)',
      problem: 'Convert a stated annual rate (NOM) of 12% compounded monthly (C/Y = 12) into its Effective Annual Rate (EFF).',
      expected: 'EFF = * 12.6825%',
      stepsNote: '[2ND] [ICONV] → 12 [ENTER] → ↑ 12 [ENTER] → ↑ [CPT]',
      keys: ['2ND', '2', '2ND', 'CEC', '1', '2', 'ENTER', 'UP', '1', '2', 'ENTER', 'UP', 'CPT'],
    },
    {
      id: 'data_stat',
      badge: 'Quant & PM · STAT',
      title: '6. Sample Mean, Sample Std Dev (Sx) & Correlation (r)',
      problem: 'Given 3 annual returns X = {4%, 10%, 16%} and benchmark Y = {3%, 8%, 13%}, enter paired data in [2ND] [DATA] and read Sample Mean (x̄) and Sample Std Dev (Sx = 6.00) in [2ND] [STAT].',
      expected: 'n = 3 · x̄ = 10 · Sx = 6',
      stepsNote: '[2ND] [DATA] [2ND] [CLR WORK] → 4 [ENTER] ↓ 3 [ENTER] ↓ 10 [ENTER] ↓ 8 [ENTER] ↓ 16 [ENTER] ↓ 13 [ENTER] → [2ND] [STAT] ↓ ↓ ↓',
      keys: [
        '2ND', '7', '2ND', 'CEC',
        '4', 'ENTER', 'DOWN', '3', 'ENTER',
        'DOWN', '1', '0', 'ENTER', 'DOWN', '8', 'ENTER',
        'DOWN', '1', '6', 'ENTER', 'DOWN', '1', '3', 'ENTER',
        '2ND', '8', 'DOWN', 'DOWN', 'DOWN'
      ],
    },
  ];

  const KEY_REFERENCE = [
    { key: '2ND + FV (CLR TVM)', topic: 'TVM', desc: 'Resets N, I/Y, PV, PMT, FV to 0 without erasing CF or Memories. Always press before starting a new TVM problem!' },
    { key: '2ND + CE|C (CLR WORK)', topic: 'Worksheets', desc: 'Clears the currently open worksheet (CF, DATA, BOND, ICONV, MEM, etc.). Has no effect in standard arithmetic mode.' },
    { key: '2ND + PMT (BGN) → 2ND + ENTER (SET)', topic: 'TVM', desc: 'Toggles between END (ordinary annuity, cash flows at period end) and BGN (annuity due, cash flows at period start).' },
    { key: '2ND + I/Y (P/Y)', topic: 'TVM', desc: 'Sets Payments per Year (P/Y) and Compounding Periods per Year (C/Y). Keep P/Y = 1, C/Y = 1 when entering periodic rates directly.' },
    { key: '2ND + PV (AMORT)', topic: 'Fixed Income / Corp', desc: 'Amortization schedule: enter P1 and P2 payment range to read ending Balance (BAL), Principal paid (PRN), and Interest paid (INT).' },
    { key: 'CF · NPV · IRR', topic: 'Cash Flows', desc: 'Enter uneven cash flows CF0, C01/F01..C32/F32 with [ENTER]. In [NPV], enter I% → ↓ → [CPT] NPV → ↓ → [CPT] NFV. In [IRR], press [CPT] IRR → ↓ → [CPT] PB / DPB.' },
    { key: '2ND + 2 (ICONV)', topic: 'Quant / FI', desc: 'Converts between Nominal APR (NOM) and Effective Annual Rate (EFF) given Compounding Frequency (C/Y).' },
    { key: '2ND + 7 (DATA) & 2ND + 8 (STAT)', topic: 'Quant / PM', desc: 'Computes n, Sample Mean (x̄), Sample Std Dev (Sx), Population Std Dev (σx), Regression Intercept (a), Slope/Beta (b), and Correlation (r).' },
    { key: '2ND + 9 (BOND)', topic: 'Fixed Income', desc: 'Computes Clean Price (PRI), Accrued Interest (AI), or Yield (YLD) between exact calendar settlement (SDT) and redemption (RDT) dates.' },
    { key: '2ND + 5 (Δ%) · 2ND + 3 (PROFIT) · 2ND + 6 (BRKEVN)', topic: 'FSA / Corp', desc: 'Compound/percentage change (%CH), gross profit margin (CST/SEL/MAR), and operating breakeven quantity (FC, VC, P, PFT, Q).' },
    { key: 'STO + 0..9 / RCL + 0..9', topic: 'Memory', desc: 'Stores or recalls up to 10 intermediate full-precision numbers (M0–M9). Supports STO + 1, STO − 1, STO × 1, STO ÷ 1.' },
    { key: 'Error 5 (Solution Not Found)', topic: 'Diagnostics', desc: 'Most common CFA exam error: you forgot the negative cash-outflow sign [+|−] on PV, PMT, or CF0, so all cash flows have the same sign!' },
  ];

  // ==========================================================================
  // Mathematical Helpers (Date,Combinatorics, TVM, IRR, Bond, Regression)
  // ==========================================================================

  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n || n > 69) return NaN;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  function nPr(n, r) {
    if (n < 0 || r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r || n > 1e6) return NaN;
    let res = 1;
    for (let i = 0; i < r; i++) res *= (n - i);
    return res;
  }

  function nCr(n, r) {
    if (n < 0 || r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r || n > 1e6) return NaN;
    const k = Math.min(r, n - r);
    let res = 1;
    for (let i = 1; i <= k; i++) res = (res * (n - k + i)) / i;
    return res;
  }

  // Parse BA II Plus MM.DDYY format (e.g. 5.1527 -> 2027-05-15; 12.3199 -> 1999-12-31)
  function parseBaDate(val) {
    const abs = Math.abs(Number(val) || 0);
    const mm = Math.floor(abs + 1e-9);
    const rem = Math.round((abs - mm) * 10000);
    const dd = Math.floor(rem / 100);
    const yy = rem % 100;
    const year = yy >= 80 ? 1900 + yy : 2000 + yy;
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const dt = new Date(Date.UTC(year, mm - 1, dd));
    if (dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd) return null;
    return { year, month: mm, day: dd, utc: dt };
  }

  function encodeBaDate(dt) {
    const mm = dt.getUTCMonth() + 1;
    const dd = dt.getUTCDate();
    const yy = dt.getUTCFullYear() % 100;
    return Number(`${mm}.${String(dd).padStart(2, '0')}${String(yy).padStart(2, '0')}`);
  }

  function daysBetweenDates(d1, d2, use360) {
    if (!d1 || !d2) return NaN;
    if (!use360) {
      return Math.round((d2.utc.getTime() - d1.utc.getTime()) / 86400000);
    }
    let y1 = d1.year, m1 = d1.month, day1 = d1.day;
    let y2 = d2.year, m2 = d2.month, day2 = d2.day;
    if (day1 === 31) day1 = 30;
    if (day2 === 31 && day1 === 30) day2 = 30;
    return (y2 - y1) * 360 + (m2 - m1) * 30 + (day2 - day1);
  }

  // Exact BA II Plus TVM Solver with P/Y, C/Y, and END/BGN
  function effectiveRatePerPayment(IY, PY, CY) {
    const nom = IY / 100;
    if (Math.abs(nom) < 1e-14) return 0;
    const base = 1 + nom / CY;
    if (base <= 0) return NaN;
    return Math.pow(base, CY / PY) - 1;
  }

  function iyFromEffectivePaymentRate(iPmt, PY, CY) {
    if (1 + iPmt <= 0) return NaN;
    return (Math.pow(1 + iPmt, PY / CY) - 1) * CY * 100;
  }

  function tvmEquation(N, i, PV, PMT, FV, type) {
    if (Math.abs(i) < 1e-12) return PV + PMT * N + FV;
    const g = Math.pow(1 + i, N);
    return PV * g + PMT * (1 + i * type) * ((g - 1) / i) + FV;
  }

  function computeTVMRegister(target, tvm) {
    const N = Number(tvm.N);
    const IY = Number(tvm.IY);
    const PV = Number(tvm.PV);
    const PMT = Number(tvm.PMT);
    const FV = Number(tvm.FV);
    const PY = Math.max(1e-6, Number(tvm.PY) || 1);
    const CY = Math.max(1e-6, Number(tvm.CY) || 1);
    const type = tvm.bgn ? 1 : 0;
    const i = effectiveRatePerPayment(IY, PY, CY);
    if (!Number.isFinite(i)) return { error: 5 };

    if (target === 'FV') {
      const res = Math.abs(i) < 1e-12
        ? -(PV + PMT * N)
        : -(PV * Math.pow(1 + i, N) + PMT * (1 + i * type) * ((Math.pow(1 + i, N) - 1) / i));
      return Number.isFinite(res) ? { value: res } : { error: 5 };
    }

    if (target === 'PV') {
      const g = Math.pow(1 + i, N);
      if (!Number.isFinite(g) || Math.abs(g) < 1e-15) return { error: 5 };
      const res = Math.abs(i) < 1e-12
        ? -(FV + PMT * N)
        : -(FV + PMT * (1 + i * type) * ((g - 1) / i)) / g;
      return Number.isFinite(res) ? { value: res } : { error: 5 };
    }

    if (target === 'PMT') {
      if (Math.abs(N) < 1e-12) return { error: 5 };
      let res;
      if (Math.abs(i) < 1e-12) {
        res = -(PV + FV) / N;
      } else {
        const g = Math.pow(1 + i, N);
        const denom = (1 + i * type) * ((g - 1) / i);
        if (Math.abs(denom) < 1e-15) return { error: 5 };
        res = -(PV * g + FV) / denom;
      }
      return Number.isFinite(res) ? { value: res } : { error: 5 };
    }

    if (target === 'N') {
      if (Math.abs(i) < 1e-12) {
        if (Math.abs(PMT) < 1e-12) return { error: 5 };
        const n0 = -(PV + FV) / PMT;
        return Number.isFinite(n0) && n0 >= 0 ? { value: n0 } : { error: 5 };
      }
      const k = PMT * (1 + i * type) / i;
      const num = k - FV;
      const den = PV + k;
      if (Math.abs(den) < 1e-15 || num / den <= 0 || 1 + i <= 0) return { error: 5 };
      const nVal = Math.log(num / den) / Math.log(1 + i);
      return Number.isFinite(nVal) ? { value: nVal } : { error: 5 };
    }

    if (target === 'IY') {
      if (Math.abs(N) < 1e-12) return { error: 5 };
      // Check cash-flow sign change requirement
      const vals = [PV, PMT, FV].filter(v => Math.abs(v) > 1e-12);
      if (vals.length < 2) return { error: 5 };
      const hasPos = vals.some(v => v > 0);
      const hasNeg = vals.some(v => v < 0);
      if (!hasPos || !hasNeg) return { error: 5 };

      const fn = rate => tvmEquation(N, rate, PV, PMT, FV, type);

      // Search grid for sign-change bracket on i in (-0.9999, 100)
      const grid = [-0.95, -0.75, -0.5, -0.25, -0.1, -0.05, -0.01, 0, 0.005, 0.01, 0.02, 0.04, 0.06, 0.08, 0.1, 0.15, 0.25, 0.5, 1, 2, 5, 10, 50];
      let lo = null, hi = null;
      for (let idx = 0; idx < grid.length - 1; idx++) {
        const a = grid[idx], b = grid[idx + 1];
        const fa = fn(a), fb = fn(b);
        if (Math.abs(fa) < 1e-12) return { value: iyFromEffectivePaymentRate(a, PY, CY) };
        if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
          lo = a; hi = b;
          if (a >= -0.05) break; // Prefer economically meaningful positive/near-zero root
        }
      }

      if (lo !== null && hi !== null) {
        let fa = fn(lo), fb = fn(hi);
        let mid = 0.5 * (lo + hi);
        for (let iter = 0; iter < 90; iter++) {
          mid = 0.5 * (lo + hi);
          const fm = fn(mid);
          if (Math.abs(fm) < 1e-12 || Math.abs(hi - lo) < 1e-13) break;
          if (fa * fm <= 0) { hi = mid; fb = fm; }
          else { lo = mid; fa = fm; }
        }
        const ans = iyFromEffectivePaymentRate(mid, PY, CY);
        return Number.isFinite(ans) ? { value: ans } : { error: 5 };
      }

      // Fallback damped Newton
      let g = 0.05;
      for (let iter = 0; iter < 100; iter++) {
        const y = fn(g);
        if (Math.abs(y) < 1e-11) {
          const ans = iyFromEffectivePaymentRate(g, PY, CY);
          return Number.isFinite(ans) ? { value: ans } : { error: 5 };
        }
        const h = 1e-7;
        const dy = (fn(g + h) - fn(g - h)) / (2 * h);
        if (!Number.isFinite(dy) || Math.abs(dy) < 1e-14) break;
        g = Math.max(-0.999, Math.min(50, g - y / dy));
      }
      return { error: 5 };
    }

    return { error: 1 };
  }

  // Compute Amortization Schedule (2ND AMORT: P1, P2 -> BAL, PRN, INT)
  function computeAmortization(tvm, p1Raw, p2Raw, decPlaces) {
    const p1 = Math.max(1, Math.round(p1Raw));
    const p2 = Math.max(p1, Math.round(p2Raw));
    const i = effectiveRatePerPayment(tvm.IY, tvm.PY, tvm.CY);
    if (!Number.isFinite(i)) return { error: 5 };
    const roundFn = v => (decPlaces >= 0 && decPlaces <= 8) ? Number(v.toFixed(decPlaces)) : v;

    let bal = Number(tvm.PV);
    const pmt = Number(tvm.PMT);
    let sumPrn = 0;
    let sumInt = 0;

    for (let t = 1; t <= p2; t++) {
      let intPart, prnPart;
      if (tvm.bgn && t === 1) {
        intPart = 0;
        prnPart = pmt;
      } else if (tvm.bgn) {
        // BGN: interest accrued on prior balance after payment
        intPart = roundFn(bal * i);
        prnPart = pmt + intPart;
      } else {
        intPart = roundFn(-bal * i); // Same sign convention as BA II Plus
        // Standard BA II Plus convention: INT has sign opposite PV when rate > 0:
        // Specifically if PV > 0 (loan received) and PMT < 0 (payment made):
        // Interest portion of payment is negative (-bal * i), principal portion = PMT - intPart
        prnPart = pmt - intPart;
      }
      bal = bal + prnPart;
      if (t >= p1 && t <= p2) {
        sumPrn += prnPart;
        sumInt += intPart;
      }
    }
    return { BAL: bal, PRN: sumPrn, INT: sumInt };
  }

  // Expand Cash Flow Worksheet into periodic stream
  function expandCashFlows(cfState) {
    const stream = [Number(cfState.cf0) || 0];
    for (let idx = 0; idx < cfState.items.length; idx++) {
      const it = cfState.items[idx];
      const f = Math.max(1, Math.min(9999, Math.round(Number(it.f) || 1)));
      const c = Number(it.c) || 0;
      for (let k = 0; k < f; k++) stream.push(c);
    }
    while (stream.length > 1 && Math.abs(stream[stream.length - 1]) < 1e-15) {
      stream.pop();
    }
    return stream;
  }

  function calcNPV(stream, ratePct) {
    const r = ratePct / 100;
    if (1 + r <= 0) return NaN;
    let total = 0;
    for (let t = 0; t < stream.length; t++) {
      total += stream[t] / Math.pow(1 + r, t);
    }
    return total;
  }

  function calcIRR(stream) {
    const hasPos = stream.some(v => v > 1e-12);
    const hasNeg = stream.some(v => v < -1e-12);
    if (!hasPos || !hasNeg) return { error: 5 };

    const fn = r => {
      let s = 0;
      for (let t = 0; t < stream.length; t++) s += stream[t] / Math.pow(1 + r, t);
      return s;
    };

    const grid = [-0.95, -0.75, -0.5, -0.25, -0.1, 0, 0.02, 0.05, 0.08, 0.1, 0.15, 0.2, 0.3, 0.5, 1, 2, 5, 10, 50];
    let lo = null, hi = null;
    for (let i = 0; i < grid.length - 1; i++) {
      const a = grid[i], b = grid[i + 1];
      const fa = fn(a), fb = fn(b);
      if (Math.abs(fa) < 1e-12) return { value: a * 100 };
      if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
        lo = a; hi = b;
        if (a >= -0.1) break;
      }
    }
    if (lo !== null && hi !== null) {
      let fa = fn(lo);
      let mid = 0.5 * (lo + hi);
      for (let iter = 0; iter < 95; iter++) {
        mid = 0.5 * (lo + hi);
        const fm = fn(mid);
        if (Math.abs(fm) < 1e-12 || Math.abs(hi - lo) < 1e-13) break;
        if (fa * fm <= 0) hi = mid;
        else { lo = mid; fa = fm; }
      }
      return { value: mid * 100 };
    }
    return { error: 5 };
  }

  function calcPayback(stream, discountPct) {
    const r = (discountPct || 0) / 100;
    let cum = stream[0] || 0;
    if (cum >= 0) return { value: 0 };
    for (let t = 1; t < stream.length; t++) {
      const cfDisc = stream[t] / Math.pow(1 + r, t);
      const nextCum = cum + cfDisc;
      if (nextCum >= -1e-12) {
        if (Math.abs(cfDisc) < 1e-15) return { value: t };
        return { value: (t - 1) + Math.abs(cum) / cfDisc };
      }
      cum = nextCum;
    }
    return { error: 5 };
  }

  // ==========================================================================
  // BAIIPlusEngine — Complete Stateful Hardware Emulator
  // ==========================================================================

  class BAIIPlusEngine {
    constructor() {
      this.soundEnabled = false;
      this.audioCtx = null;
      this.listeners = new Set();
      this.replayTimer = null;
      this.resetAll(true);
      this.loadPersisted();
    }

    resetAll(initialBoot = false) {
      this.powerOn = true;
      this.dec = 4; // CFA popular setup: 4 decimals (user can set 0..9 where 9 = floating)
      this.angleMode = 'DEG'; // DEG | RAD
      this.numSep = 'US'; // US | EU
      this.calcMethod = 'AOS'; // AOS | Chn

      // Modifiers
      this.second = false;
      this.inv = false;
      this.hyp = false;
      this.cpt = false;
      this.pendingMemAction = null; // null | { mode: 'STO'|'RCL', arith: null|'+'|'-'|'*'|'/' }

      // Standard Display & Entry Buffer
      this.currentValue = 0;
      this.lastAns = 0;
      this.entryStr = '';
      this.isTyping = false;
      this.hasFreshValue = false;
      this.errorCode = null; // null | 1..9
      this.promptLabel = '';
      this.computedFlag = false;
      this.statusHint = 'Standard AOS Mode · Press [2ND] for gold functions';

      // Expression Stack (AOS & Chn + Parentheses)
      this.valStack = [];
      this.opStack = [];
      this.constK = { active: false, op: null, rhs: 0 };

      // 10 Memory Registers M0..M9
      this.memories = new Array(10).fill(0);

      // TVM Registers
      this.tvm = { N: 0, IY: 0, PV: 0, PMT: 0, FV: 0, PY: 1, CY: 1, bgn: false };

      // Worksheets State
      this.activeWorksheet = null; // null | 'PY' | 'BGN' | 'AMORT' | 'CF' | 'NPV' | 'IRR' | 'ICONV' | 'DATA' | 'STAT' | 'DATE' | 'PCTCH' | 'PROFIT' | 'BRKEVN' | 'DEPR' | 'BOND' | 'MEM' | 'FORMAT' | 'RESET'
      this.wsIndex = 0;

      this.amort = { P1: 1, P2: 1 };
      this.cf = { cf0: 0, items: [{ c: 0, f: 1 }], I: 0, npv: 0, nfv: 0, irr: 0, pb: 0, dpb: 0 };
      this.iconv = { NOM: 0, EFF: 0, CY: 1 };
      this.dataWs = { pairs: [{ x: 0, y: 0, used: false }], model: 'LIN' }; // LIN | 1-V | LOG | EXP | PWR
      this.dateWs = { DT1: 1.0127, DT2: 12.3127, DBD: 364, use360: false };
      this.pctChWs = { OLD: 0, NEW: 0, PCH: 0, NPD: 1 };
      this.profitWs = { CST: 0, SEL: 0, MAR: 0 };
      this.brkevnWs = { FC: 0, VC: 0, P: 0, PFT: 0, Q: 0 };
      this.deprWs = { method: 'SL', dbRate: 200, LIF: 5, M01: 1, CST: 1000, SAL: 0, YR: 1 };
      this.bondWs = { SDT: 1.0127, CPN: 6, RDT: 1.0132, RV: 100, use360: false, freq: 2, YLD: 6, PRI: 100, AI: 0 };

      if (initialBoot) {
        this.keyTape = [];
      }
    }

    savePersisted() {
      try {
        const snap = {
          dec: this.dec,
          angleMode: this.angleMode,
          calcMethod: this.calcMethod,
          currentValue: this.currentValue,
          lastAns: this.lastAns,
          memories: this.memories,
          tvm: this.tvm,
          cf: this.cf,
          iconv: this.iconv,
        };
        localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(snap));
      } catch (_) {}
    }

    loadPersisted() {
      try {
        const raw = localStorage.getItem(CALC_STORAGE_KEY);
        if (!raw) return;
        const snap = JSON.parse(raw);
        if (typeof snap.dec === 'number') this.dec = snap.dec;
        if (snap.angleMode) this.angleMode = snap.angleMode;
        if (snap.calcMethod) this.calcMethod = snap.calcMethod;
        if (typeof snap.currentValue === 'number') this.currentValue = snap.currentValue;
        if (typeof snap.lastAns === 'number') this.lastAns = snap.lastAns;
        if (Array.isArray(snap.memories) && snap.memories.length === 10) this.memories = snap.memories;
        if (snap.tvm) Object.assign(this.tvm, snap.tvm);
        if (snap.cf && Array.isArray(snap.cf.items)) Object.assign(this.cf, snap.cf);
        if (snap.iconv) Object.assign(this.iconv, snap.iconv);
      } catch (_) {}
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      this.savePersisted();
      for (const fn of this.listeners) fn(this);
    }

    playClick() {
      if (!this.soundEnabled) return;
      try {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return;
        if (!this.audioCtx) this.audioCtx = new Ctx();
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(760, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(220, this.audioCtx.currentTime + 0.022);
        gain.gain.setValueAtTime(0.055, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.024);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.025);
      } catch (_) {}
    }

    formatNumber(num) {
      if (!Number.isFinite(num)) return 'Error 1';
      if (Math.abs(num) > 9.999999999e99) return 'Error 3';
      const clean = Math.abs(num) < 1e-13 ? 0 : num;

      if (Math.abs(clean) >= 1e10 || (clean !== 0 && Math.abs(clean) < 1e-8)) {
        return clean.toExponential(6);
      }

      let rawStr;
      if (this.dec === 9) {
        // Floating-point mode on BA II Plus (up to 10 significant digits, strip trailing zeros)
        rawStr = Number(clean.toPrecision(10)).toString();
      } else {
        rawStr = clean.toFixed(this.dec);
      }

      const neg = rawStr.startsWith('-');
      const unsigned = neg ? rawStr.slice(1) : rawStr;
      const [intPart, fracPart] = unsigned.split('.');
      const thSep = this.numSep === 'EU' ? '.' : ',';
      const decSep = this.numSep === 'EU' ? ',' : '.';
      const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thSep);
      const out = fracPart !== undefined ? `${groupedInt}${decSep}${fracPart}` : groupedInt;
      return (neg ? '-' : '') + out;
    }

    getEntryValue() {
      if (!this.isTyping) return this.currentValue;
      const v = parseFloat(this.entryStr);
      return Number.isFinite(v) ? v : 0;
    }

    commitTyping() {
      if (this.isTyping) {
        this.currentValue = this.getEntryValue();
        this.isTyping = false;
        this.entryStr = '';
      }
    }

    setResult(val, label = '', computed = false) {
      if (!Number.isFinite(val) || Math.abs(val) > 9.999999999e99) {
        this.errorCode = 1;
        this.isTyping = false;
        this.entryStr = '';
        return;
      }
      this.currentValue = Math.abs(val) < 1e-14 ? 0 : val;
      this.isTyping = false;
      this.entryStr = '';
      this.promptLabel = label;
      this.computedFlag = computed;
      this.hasFreshValue = true;
    }

    recordTape(label, isSec = false) {
      this.keyTape.push({ label, isSec, ts: Date.now() });
      if (this.keyTape.length > 80) this.keyTape.shift();
    }

    stopAutoReplay() {
      if (this.replayTimer) {
        clearTimeout(this.replayTimer);
        this.replayTimer = null;
      }
    }

    autoReplayKeys(keyIds, onStepKey) {
      this.stopAutoReplay();
      let idx = 0;
      const step = () => {
        if (idx >= keyIds.length) {
          this.replayTimer = null;
          onStepKey && onStepKey(null, true);
          return;
        }
        const kid = keyIds[idx++];
        this.pressKey(kid);
        onStepKey && onStepKey(kid, false);
        this.replayTimer = setTimeout(step, 260);
      };
      step();
    }

    // ========================================================================
    // Primary Key Dispatcher
    // ========================================================================
    pressKey(keyId) {
      this.playClick();
      if (global.navigator?.vibrate) {
        try { global.navigator.vibrate(6); } catch (_) {}
      }

      const keyDef = KEYPAD_LAYOUT.find(k => k.id === keyId);
      if (!keyDef) return;

      // Power key always works
      if (keyId === 'ONOFF') {
        this.powerOn = !this.powerOn;
        this.second = false;
        this.cpt = false;
        this.inv = false;
        this.hyp = false;
        this.errorCode = null;
        this.recordTape('ON/OFF', false);
        this.emit();
        return;
      }

      if (!this.powerOn) return;

      // Clear error state on CE|C or 2ND QUIT
      if (this.errorCode !== null) {
        if (keyId === 'CEC' || (this.second && keyId === 'CPT')) {
          this.errorCode = null;
          this.second = false;
          this.cpt = false;
          if (this.activeWorksheet) this.loadWorksheetRow();
          this.recordTape(keyDef.primary, false);
          this.emit();
        }
        return;
      }

      // Toggle 2ND
      if (keyId === '2ND') {
        this.second = !this.second;
        this.recordTape('2ND', true);
        this.emit();
        return;
      }

      const useSec = this.second;
      this.second = false;
      this.recordTape(useSec && keyDef.sec ? keyDef.sec : keyDef.primary, useSec && Boolean(keyDef.sec));

      // Pending STO / RCL memory capture
      if (this.pendingMemAction) {
        if (this.handlePendingMemKey(keyId, useSec)) {
          this.emit();
          return;
        }
      }

      // Global 2ND functions (QUIT, FORMAT, RESET, Worksheets, etc.)
      if (useSec) {
        this.handleSecondFunction(keyId);
        this.emit();
        return;
      }

      // Compute modifier [CPT]
      if (keyId === 'CPT') {
        if (this.activeWorksheet) {
          this.computeActiveWorksheetRow();
        } else {
          this.cpt = !this.cpt;
          this.statusHint = this.cpt ? 'CPT active — press N, I/Y, PV, PMT, or FV to solve' : 'Standard Mode';
        }
        this.emit();
        return;
      }

      // If CPT is armed and a TVM key is pressed
      if (this.cpt) {
        this.cpt = false;
        if (['N', 'IY', 'PV', 'PMT', 'FV'].includes(keyId)) {
          this.activeWorksheet = null;
          const out = computeTVMRegister(keyId, this.tvm);
          if (out.error) {
            this.errorCode = out.error;
            this.statusHint = 'Error 5: Check cash-flow signs (+|− on PV or PMT)!';
          } else {
            this.tvm[keyId] = out.value;
            this.lastAns = out.value;
            const lbl = keyId === 'IY' ? 'I/Y =' : `${keyId} =`;
            this.setResult(out.value, lbl, true);
            this.hasFreshValue = false;
            this.statusHint = `Solved ${lbl.replace(' =', '')} using P/Y=${this.tvm.PY}, C/Y=${this.tvm.CY}, ${this.tvm.bgn ? 'BGN' : 'END'}`;
          }
          this.emit();
          return;
        }
      }

      // Direct Worksheet Entry Keys: CF, NPV, IRR
      if (keyId === 'CF' || keyId === 'NPV' || keyId === 'IRR') {
        this.openWorksheet(keyId);
        this.emit();
        return;
      }

      // TVM Keys (N, I/Y, PV, PMT, FV) — exit worksheet and store/inspect immediately!
      if (['N', 'IY', 'PV', 'PMT', 'FV'].includes(keyId)) {
        const hadFresh = this.isTyping || this.hasFreshValue;
        this.commitTyping();
        this.activeWorksheet = null;
        const lbl = keyId === 'IY' ? 'I/Y =' : `${keyId} =`;
        if (hadFresh) {
          this.tvm[keyId] = this.currentValue;
          this.statusHint = `Stored ${lbl.replace(' =', '')} = ${this.formatNumber(this.currentValue)} (press [CPT] + target register to solve)`;
        } else {
          this.currentValue = this.tvm[keyId];
          this.statusHint = `Inspecting ${lbl.replace(' =', '')} · Type a value then press [${lbl.replace(' =', '')}] to overwrite`;
        }
        this.promptLabel = lbl;
        this.computedFlag = false;
        this.hasFreshValue = false;
        this.valStack = [];
        this.opStack = [];
        this.emit();
        return;
      }

      // Worksheet-specific navigation & ENTER
      if (this.activeWorksheet) {
        if (keyId === 'ENTER') {
          this.storeActiveWorksheetRow();
          this.emit();
          return;
        }
        if (keyId === 'UP' || keyId === 'DOWN') {
          this.stepWorksheet(keyId === 'DOWN' ? 1 : -1);
          this.emit();
          return;
        }
      } else {
        if (keyId === 'ENTER') {
          this.evaluateAll();
          this.emit();
          return;
        }
      }

      // Digit & Decimal Entry
      if (/^[0-9]$/.test(keyId)) {
        this.appendDigit(keyId);
        this.emit();
        return;
      }
      if (keyId === 'DOT') {
        this.appendDecimal();
        this.emit();
        return;
      }
      if (keyId === 'SIGN') {
        this.toggleSign();
        this.emit();
        return;
      }
      if (keyId === 'BACK') {
        this.backspaceDigit();
        this.emit();
        return;
      }
      if (keyId === 'CEC') {
        this.handleClearEntry();
        this.emit();
        return;
      }

      // Memory STO / RCL
      if (keyId === 'STO' || keyId === 'RCL') {
        this.commitTyping();
        this.pendingMemAction = { mode: keyId, arith: null };
        this.promptLabel = `${keyId}`;
        this.statusHint = `${keyId} active — press digit [0]–[9]${keyId === 'RCL' ? ' or TVM key' : ' (or +, −, ×, ÷ then 0–9)'}`;
        this.emit();
        return;
      }

      // Inverse modifier
      if (keyId === 'INV') {
        this.inv = !this.inv;
        this.emit();
        return;
      }

      // Immediate Unary Math Functions
      if (['SQRT', 'SQ', 'INVX', 'LN', 'PCT'].includes(keyId)) {
        this.applyPrimaryUnary(keyId);
        this.emit();
        return;
      }

      // Parentheses
      if (keyId === 'LPAREN') {
        this.opStack.push('(');
        this.isTyping = false;
        this.entryStr = '';
        this.promptLabel = '(';
        this.emit();
        return;
      }
      if (keyId === 'RPAREN') {
        this.closeParen();
        this.emit();
        return;
      }

      // Binary Operators (+, −, ×, ÷, y^x) & Equals (=)
      if (['ADD', 'SUB', 'MUL', 'DIV', 'YX'].includes(keyId)) {
        this.pushOperator(keyId);
        this.emit();
        return;
      }
      if (keyId === 'EQ') {
        this.evaluateAll();
        this.emit();
        return;
      }
    }

    // ========================================================================
    // Digit Entry, Clear & Memory Handlers
    // ========================================================================
    appendDigit(d) {
      this.computedFlag = false;
      if (!this.activeWorksheet) this.promptLabel = '';
      if (!this.isTyping) {
        this.isTyping = true;
        this.entryStr = d;
      } else {
        const plainDigits = this.entryStr.replace(/[-.]/g, '');
        if (plainDigits.length >= 10) return;
        if (this.entryStr === '0') this.entryStr = d;
        else if (this.entryStr === '-0') this.entryStr = '-' + d;
        else this.entryStr += d;
      }
      this.hasFreshValue = true;
      if (this.activeWorksheet) {
        this.statusHint = 'Worksheet entry pending — press [ENTER] to confirm!';
      }
    }

    appendDecimal() {
      this.computedFlag = false;
      if (!this.activeWorksheet) this.promptLabel = '';
      if (!this.isTyping) {
        this.isTyping = true;
        this.entryStr = '0.';
      } else if (!this.entryStr.includes('.')) {
        this.entryStr += '.';
      }
      this.hasFreshValue = true;
    }

    toggleSign() {
      if (this.isTyping) {
        if (this.entryStr.startsWith('-')) this.entryStr = this.entryStr.slice(1);
        else this.entryStr = '-' + this.entryStr;
      } else {
        this.currentValue = -this.currentValue;
        this.hasFreshValue = true;
      }
    }

    backspaceDigit() {
      if (!this.isTyping) return;
      this.entryStr = this.entryStr.slice(0, -1);
      if (this.entryStr === '' || this.entryStr === '-') {
        this.entryStr = '0';
      }
    }

    handleClearEntry() {
      this.inv = false;
      this.hyp = false;
      this.cpt = false;
      this.pendingMemAction = null;
      if (this.activeWorksheet) {
        this.isTyping = false;
        this.entryStr = '';
        this.loadWorksheetRow();
        this.statusHint = 'Cleared entry · Use [2ND] [CLR WORK] to clear entire worksheet';
        return;
      }
      if (this.isTyping || this.currentValue !== 0) {
        this.isTyping = false;
        this.entryStr = '';
        this.currentValue = 0;
        this.promptLabel = '';
        this.computedFlag = false;
        this.hasFreshValue = true;
      } else {
        this.valStack = [];
        this.opStack = [];
        this.promptLabel = '';
        this.statusHint = 'Cleared pending arithmetic expression (TVM & CF preserved)';
      }
    }

    handlePendingMemKey(keyId, useSec) {
      const act = this.pendingMemAction;
      if (act.mode === 'STO' && !act.arith && ['ADD', 'SUB', 'MUL', 'DIV'].includes(keyId)) {
        act.arith = keyId;
        this.promptLabel = `STO ${keyId === 'ADD' ? '+' : keyId === 'SUB' ? '-' : keyId === 'MUL' ? '×' : '÷'}`;
        return true;
      }
      if (/^[0-9]$/.test(keyId) && !useSec) {
        const slot = Number(keyId);
        if (act.mode === 'STO') {
          const v = this.getEntryValue();
          if (act.arith === 'ADD') this.memories[slot] += v;
          else if (act.arith === 'SUB') this.memories[slot] -= v;
          else if (act.arith === 'MUL') this.memories[slot] *= v;
          else if (act.arith === 'DIV') {
            if (Math.abs(v) < 1e-15) { this.errorCode = 2; this.pendingMemAction = null; return true; }
            this.memories[slot] /= v;
          } else {
            this.memories[slot] = v;
          }
          this.promptLabel = `M${slot} =`;
          this.isTyping = false;
          this.entryStr = '';
          this.hasFreshValue = true;
          this.statusHint = `Stored into Memory M${slot}`;
        } else {
          const recalled = this.memories[slot];
          this.currentValue = recalled;
          this.isTyping = false;
          this.entryStr = '';
          this.hasFreshValue = true;
          if (!this.activeWorksheet) this.promptLabel = `M${slot} =`;
          this.statusHint = `Recalled M${slot} = ${this.formatNumber(recalled)}`;
        }
        this.pendingMemAction = null;
        return true;
      }
      if (act.mode === 'RCL' && ['N', 'IY', 'PV', 'PMT', 'FV'].includes(keyId) && !useSec) {
        const recalled = this.tvm[keyId];
        this.currentValue = recalled;
        this.isTyping = false;
        this.entryStr = '';
        this.hasFreshValue = true;
        this.promptLabel = keyId === 'IY' ? 'I/Y =' : `${keyId} =`;
        this.pendingMemAction = null;
        return true;
      }
      this.pendingMemAction = null;
      return false;
    }

    // ========================================================================
    // Standard Math & Algebraic Precedence (AOS vs Chn)
    // ========================================================================
    opPrecedence(op) {
      if (op === '(') return 0;
      if (op === 'ADD' || op === 'SUB') return 1;
      if (op === 'MUL' || op === 'DIV') return 2;
      if (op === 'YX' || op === 'NPR' || op === 'NCR') return 3;
      return 0;
    }

    applyBinary(op, a, b) {
      if (op === 'ADD') return a + b;
      if (op === 'SUB') return a - b;
      if (op === 'MUL') return a * b;
      if (op === 'DIV') return Math.abs(b) < 1e-15 ? NaN : a / b;
      if (op === 'YX') return Math.pow(a, b);
      if (op === 'NPR') return nPr(a, b);
      if (op === 'NCR') return nCr(a, b);
      return b;
    }

    pushOperator(op) {
      if (this.activeWorksheet) {
        // Allow inline arithmetic even inside worksheet entry before [ENTER]
      }
      const val = this.getEntryValue();
      this.isTyping = false;
      this.entryStr = '';

      if (this.inv && op === 'YX') {
        // INV + y^x computes y^(1/x)
        this.inv = false;
      }

      this.valStack.push(val);
      while (this.opStack.length > 0) {
        const topOp = this.opStack[this.opStack.length - 1];
        if (topOp === '(') break;
        const shouldPop = this.calcMethod === 'Chn'
          ? true
          : this.opPrecedence(topOp) >= this.opPrecedence(op);
        if (!shouldPop) break;
        this.opStack.pop();
        const rhs = this.valStack.pop();
        const lhs = this.valStack.pop();
        const r = this.applyBinary(topOp, lhs, rhs);
        if (!Number.isFinite(r)) {
          this.errorCode = topOp === 'DIV' ? 2 : 1;
          this.valStack = [];
          this.opStack = [];
          return;
        }
        this.valStack.push(r);
        this.currentValue = r;
      }
      this.opStack.push(op);
      if (!this.activeWorksheet) {
        const sym = { ADD: '+', SUB: '−', MUL: '×', DIV: '÷', YX: 'yˣ', NPR: 'P', NCR: 'C' }[op] || '';
        this.promptLabel = sym;
      }
    }

    closeParen() {
      const val = this.getEntryValue();
      this.isTyping = false;
      this.entryStr = '';
      this.valStack.push(val);
      while (this.opStack.length > 0 && this.opStack[this.opStack.length - 1] !== '(') {
        const topOp = this.opStack.pop();
        const rhs = this.valStack.pop();
        const lhs = this.valStack.pop();
        const r = this.applyBinary(topOp, lhs, rhs);
        if (!Number.isFinite(r)) {
          this.errorCode = 1;
          this.valStack = [];
          this.opStack = [];
          return;
        }
        this.valStack.push(r);
      }
      if (this.opStack[this.opStack.length - 1] === '(') this.opStack.pop();
      if (this.valStack.length > 0) {
        this.currentValue = this.valStack.pop();
        this.hasFreshValue = true;
      }
      if (!this.activeWorksheet) this.promptLabel = '';
    }

    evaluateAll() {
      if (this.opStack.length === 0 && this.constK.active) {
        const r = this.applyBinary(this.constK.op, this.getEntryValue(), this.constK.rhs);
        this.lastAns = r;
        this.setResult(r, '', false);
        return;
      }
      const val = this.getEntryValue();
      this.isTyping = false;
      this.entryStr = '';
      if (this.opStack.length === 0) {
        this.currentValue = val;
        this.lastAns = val;
        this.hasFreshValue = true;
        if (!this.activeWorksheet) this.promptLabel = '';
        return;
      }

      const lastOp = this.opStack[this.opStack.length - 1];
      this.constK.op = lastOp;
      this.constK.rhs = val;

      this.valStack.push(val);
      while (this.opStack.length > 0) {
        const topOp = this.opStack.pop();
        if (topOp === '(') continue;
        const rhs = this.valStack.pop();
        const lhs = this.valStack.pop() ?? 0;
        const r = this.applyBinary(topOp, lhs, rhs);
        if (!Number.isFinite(r)) {
          this.errorCode = topOp === 'DIV' ? 2 : 1;
          this.valStack = [];
          this.opStack = [];
          return;
        }
        this.valStack.push(r);
      }
      const finalVal = this.valStack.pop() ?? val;
      this.valStack = [];
      this.lastAns = finalVal;
      if (this.activeWorksheet) {
        this.currentValue = finalVal;
        this.isTyping = true;
        this.entryStr = String(finalVal);
      } else {
        this.setResult(finalVal, '', false);
      }
    }

    applyPrimaryUnary(keyId) {
      const x = this.getEntryValue();
      let r = x;
      if (keyId === 'SQRT') r = x < 0 ? NaN : Math.sqrt(x);
      else if (keyId === 'SQ') r = x * x;
      else if (keyId === 'INVX') {
        if (Math.abs(x) < 1e-15) { this.errorCode = 2; return; }
        r = 1 / x;
      } else if (keyId === 'LN') {
        if (this.inv) { r = Math.exp(x); this.inv = false; }
        else r = x <= 0 ? NaN : Math.log(x);
      } else if (keyId === 'PCT') {
        const topOp = this.opStack[this.opStack.length - 1];
        const base = this.valStack[this.valStack.length - 1];
        if ((topOp === 'ADD' || topOp === 'SUB') && Number.isFinite(base)) {
          r = base * (x / 100);
        } else {
          r = x / 100;
        }
      }
      if (!Number.isFinite(r)) {
        this.errorCode = 1;
        return;
      }
      this.currentValue = r;
      this.isTyping = false;
      this.entryStr = '';
      this.hasFreshValue = true;
      if (this.activeWorksheet) {
        this.isTyping = true;
        this.entryStr = String(r);
      }
    }

    // ========================================================================
    // 2ND Gold Functions & Worksheet Launchers
    // ========================================================================
    handleSecondFunction(keyId) {
      // 2ND QUIT (above CPT)
      if (keyId === 'CPT') {
        this.activeWorksheet = null;
        this.wsIndex = 0;
        this.isTyping = false;
        this.entryStr = '';
        this.currentValue = 0;
        this.promptLabel = '';
        this.computedFlag = false;
        this.hasFreshValue = false;
        this.statusHint = 'Returned to Standard Mode';
        return;
      }

      // 2ND SET (above ENTER)
      if (keyId === 'ENTER') {
        this.toggleWorksheetSetting();
        return;
      }

      // 2ND DEL / INS (above UP / DOWN)
      if (keyId === 'UP') { this.deleteWorksheetItem(); return; }
      if (keyId === 'DOWN') { this.insertWorksheetItem(); return; }

      // 2ND ×P/Y (above N)
      if (keyId === 'N') {
        const v = this.getEntryValue() * this.tvm.PY;
        this.setResult(v, '', false);
        this.statusHint = `Multiplied by P/Y (${this.tvm.PY}) → press [N] to store total periods`;
        return;
      }

      // 2ND P/Y (above I/Y)
      if (keyId === 'IY') { this.openWorksheet('PY'); return; }
      // 2ND AMORT (above PV)
      if (keyId === 'PV') { this.openWorksheet('AMORT'); return; }
      // 2ND BGN (above PMT)
      if (keyId === 'PMT') { this.openWorksheet('BGN'); return; }
      // 2ND CLR TVM (above FV)
      if (keyId === 'FV') {
        this.tvm.N = 0; this.tvm.IY = 0; this.tvm.PV = 0; this.tvm.PMT = 0; this.tvm.FV = 0;
        if (!this.activeWorksheet) {
          this.currentValue = 0;
          this.isTyping = false;
          this.entryStr = '';
          this.promptLabel = '';
          this.computedFlag = false;
          this.hasFreshValue = false;
        }
        this.statusHint = 'CLR TVM: Reset N, I/Y, PV, PMT, FV to 0';
        return;
      }

      // 2ND K (above %)
      if (keyId === 'PCT') {
        this.constK.active = !this.constK.active;
        this.statusHint = this.constK.active ? 'Constant K active' : 'Constant K off';
        return;
      }

      // 2ND RAND (above ÷)
      if (keyId === 'DIV') {
        this.setResult(Math.random(), '', false);
        return;
      }

      // 2ND HYP (above INV)
      if (keyId === 'INV') {
        this.hyp = !this.hyp;
        return;
      }

      // 2ND SIN / COS / TAN (above (, ), y^x)
      if (['LPAREN', 'RPAREN', 'YX'].includes(keyId)) {
        let x = this.getEntryValue();
        const toRad = d => (d * Math.PI) / 180;
        const fromRad = r => (r * 180) / Math.PI;
        let r = NaN;
        const fnIdx = keyId === 'LPAREN' ? 'SIN' : keyId === 'RPAREN' ? 'COS' : 'TAN';
        if (this.hyp) {
          if (this.inv) {
            r = fnIdx === 'SIN' ? Math.asinh(x) : fnIdx === 'COS' ? Math.acosh(x) : Math.atanh(x);
          } else {
            r = fnIdx === 'SIN' ? Math.sinh(x) : fnIdx === 'COS' ? Math.cosh(x) : Math.tanh(x);
          }
        } else if (this.inv) {
          const rad = fnIdx === 'SIN' ? Math.asin(x) : fnIdx === 'COS' ? Math.acos(x) : Math.atan(x);
          r = this.angleMode === 'DEG' ? fromRad(rad) : rad;
        } else {
          const rad = this.angleMode === 'DEG' ? toRad(x) : x;
          r = fnIdx === 'SIN' ? Math.sin(rad) : fnIdx === 'COS' ? Math.cos(rad) : Math.tan(rad);
        }
        this.inv = false;
        this.hyp = false;
        this.setResult(r, '', false);
        return;
      }

      // 2ND x! (above ×)
      if (keyId === 'MUL') {
        this.setResult(factorial(this.getEntryValue()), '', false);
        return;
      }

      // 2ND e^x (above LN)
      if (keyId === 'LN') {
        this.setResult(Math.exp(this.getEntryValue()), '', false);
        return;
      }

      // 2ND nPr / nCr (above − / +)
      if (keyId === 'SUB') { this.pushOperator('NPR'); return; }
      if (keyId === 'ADD') { this.pushOperator('NCR'); return; }

      // 2ND ROUND (above STO)
      if (keyId === 'STO') {
        const x = this.getEntryValue();
        const d = this.dec === 9 ? 9 : this.dec;
        this.setResult(Number(x.toFixed(d)), '', false);
        return;
      }

      // 2ND ANS (above =)
      if (keyId === 'EQ') {
        this.currentValue = this.lastAns;
        this.isTyping = false;
        this.entryStr = '';
        this.hasFreshValue = true;
        return;
      }

      // 2ND CLR WORK (above CE|C)
      if (keyId === 'CEC') {
        this.clearActiveWorksheet();
        return;
      }

      // Number-key Worksheets:
      // 7=DATA, 8=STAT, 9=BOND, 4=DEPR, 5=Δ%, 6=BRKEVN, 1=DATE, 2=ICONV, 3=PROFIT, 0=MEM, .=FORMAT, +|−=RESET
      const wsMap = {
        '7': 'DATA', '8': 'STAT', '9': 'BOND',
        '4': 'DEPR', '5': 'PCTCH', '6': 'BRKEVN',
        '1': 'DATE', '2': 'ICONV', '3': 'PROFIT',
        '0': 'MEM', 'DOT': 'FORMAT', 'SIGN': 'RESET'
      };
      if (wsMap[keyId]) {
        this.openWorksheet(wsMap[keyId]);
      }
    }

    // ========================================================================
    // Prompted Worksheets Engine
    // ========================================================================
    openWorksheet(ws) {
      this.commitTyping();
      this.activeWorksheet = ws;
      this.wsIndex = 0;
      this.isTyping = false;
      this.entryStr = '';
      this.computedFlag = false;
      this.loadWorksheetRow();
    }

    getWorksheetRows() {
      const ws = this.activeWorksheet;
      if (ws === 'PY') {
        return [
          { key: 'PY', label: 'P/Y =', val: this.tvm.PY, editable: true },
          { key: 'CY', label: 'C/Y =', val: this.tvm.CY, editable: true },
        ];
      }
      if (ws === 'BGN') {
        return [{ key: 'BGN', label: this.tvm.bgn ? 'BGN' : 'END', textOnly: true, toggleable: true }];
      }
      if (ws === 'AMORT') {
        const res = computeAmortization(this.tvm, this.amort.P1, this.amort.P2, this.dec);
        return [
          { key: 'P1', label: 'P1 =', val: this.amort.P1, editable: true },
          { key: 'P2', label: 'P2 =', val: this.amort.P2, editable: true },
          { key: 'BAL', label: 'BAL =', val: res.BAL ?? 0, computed: true },
          { key: 'PRN', label: 'PRN =', val: res.PRN ?? 0, computed: true },
          { key: 'INT', label: 'INT =', val: res.INT ?? 0, computed: true },
        ];
      }
      if (ws === 'CF') {
        const rows = [{ key: 'CF0', label: 'CF0 =', val: this.cf.cf0, editable: true }];
        this.cf.items.forEach((it, idx) => {
          const tag = String(idx + 1).padStart(2, '0');
          rows.push({ key: `C_${idx}`, label: `C${tag} =`, val: it.c, editable: true, itemIdx: idx });
          rows.push({ key: `F_${idx}`, label: `F${tag} =`, val: it.f, editable: true, itemIdx: idx });
        });
        return rows;
      }
      if (ws === 'NPV') {
        return [
          { key: 'I', label: 'I =', val: this.cf.I, editable: true },
          { key: 'NPV', label: 'NPV =', val: this.cf.npv, computable: true },
          { key: 'NFV', label: 'NFV =', val: this.cf.nfv, computable: true },
        ];
      }
      if (ws === 'IRR') {
        return [
          { key: 'IRR', label: 'IRR =', val: this.cf.irr, computable: true },
          { key: 'PB', label: 'PB =', val: this.cf.pb, computable: true },
          { key: 'DPB', label: 'DPB =', val: this.cf.dpb, computable: true },
        ];
      }
      if (ws === 'ICONV') {
        return [
          { key: 'NOM', label: 'NOM =', val: this.iconv.NOM, editable: true, computable: true },
          { key: 'EFF', label: 'EFF =', val: this.iconv.EFF, editable: true, computable: true },
          { key: 'CY', label: 'C/Y =', val: this.iconv.CY, editable: true },
        ];
      }
      if (ws === 'DATA') {
        const rows = [];
        const list = this.dataWs.pairs;
        for (let i = 0; i < list.length; i++) {
          const tag = String(i + 1).padStart(2, '0');
          rows.push({ key: `X_${i}`, label: `X${tag} =`, val: list[i].x, editable: true, idx: i });
          if (this.dataWs.model !== '1-V') {
            rows.push({ key: `Y_${i}`, label: `Y${tag} =`, val: list[i].y, editable: true, idx: i });
          }
        }
        return rows;
      }
      if (ws === 'STAT') {
        const st = this.computeStats();
        const rows = [{ key: 'MODEL', label: this.dataWs.model, textOnly: true, toggleable: true }];
        rows.push({ key: 'n', label: 'n =', val: st.n });
        rows.push({ key: 'meanX', label: 'x̄ =', val: st.meanX });
        rows.push({ key: 'Sx', label: 'Sx =', val: st.Sx });
        rows.push({ key: 'popX', label: 'σx =', val: st.popX });
        if (this.dataWs.model !== '1-V') {
          rows.push({ key: 'meanY', label: 'ȳ =', val: st.meanY });
          rows.push({ key: 'Sy', label: 'Sy =', val: st.Sy });
          rows.push({ key: 'popY', label: 'σy =', val: st.popY });
          rows.push({ key: 'a', label: 'a =', val: st.a });
          rows.push({ key: 'b', label: 'b =', val: st.b });
          rows.push({ key: 'r', label: 'r =', val: st.r });
        }
        return rows;
      }
      if (ws === 'DATE') {
        return [
          { key: 'DT1', label: 'DT1 =', val: this.dateWs.DT1, editable: true },
          { key: 'DT2', label: 'DT2 =', val: this.dateWs.DT2, editable: true, computable: true },
          { key: 'DBD', label: 'DBD =', val: this.dateWs.DBD, editable: true, computable: true },
          { key: 'DAYCNT', label: this.dateWs.use360 ? '360' : 'ACT', textOnly: true, toggleable: true },
        ];
      }
      if (ws === 'PCTCH') {
        return [
          { key: 'OLD', label: 'OLD =', val: this.pctChWs.OLD, editable: true, computable: true },
          { key: 'NEW', label: 'NEW =', val: this.pctChWs.NEW, editable: true, computable: true },
          { key: 'PCH', label: '%CH =', val: this.pctChWs.PCH, editable: true, computable: true },
          { key: 'NPD', label: '#PD =', val: this.pctChWs.NPD, editable: true },
        ];
      }
      if (ws === 'PROFIT') {
        return [
          { key: 'CST', label: 'CST =', val: this.profitWs.CST, editable: true, computable: true },
          { key: 'SEL', label: 'SEL =', val: this.profitWs.SEL, editable: true, computable: true },
          { key: 'MAR', label: 'MAR =', val: this.profitWs.MAR, editable: true, computable: true },
        ];
      }
      if (ws === 'BRKEVN') {
        return [
          { key: 'FC', label: 'FC =', val: this.brkevnWs.FC, editable: true, computable: true },
          { key: 'VC', label: 'VC =', val: this.brkevnWs.VC, editable: true, computable: true },
          { key: 'P', label: 'P =', val: this.brkevnWs.P, editable: true, computable: true },
          { key: 'PFT', label: 'PFT =', val: this.brkevnWs.PFT, editable: true, computable: true },
          { key: 'Q', label: 'Q =', val: this.brkevnWs.Q, editable: true, computable: true },
        ];
      }
      if (ws === 'DEPR') {
        const dp = this.computeDepr();
        return [
          { key: 'METH', label: this.deprWs.method === 'DB' ? `DB=${this.deprWs.dbRate}` : this.deprWs.method, textOnly: true, toggleable: true },
          { key: 'LIF', label: 'LIF =', val: this.deprWs.LIF, editable: true },
          { key: 'M01', label: 'M01 =', val: this.deprWs.M01, editable: true },
          { key: 'CST', label: 'CST =', val: this.deprWs.CST, editable: true },
          { key: 'SAL', label: 'SAL =', val: this.deprWs.SAL, editable: true },
          { key: 'YR', label: 'YR =', val: this.deprWs.YR, editable: true },
          { key: 'DEP', label: 'DEP =', val: dp.DEP, computed: true },
          { key: 'RBV', label: 'RBV =', val: dp.RBV, computed: true },
          { key: 'RDV', label: 'RDV =', val: dp.RDV, computed: true },
        ];
      }
      if (ws === 'BOND') {
        return [
          { key: 'SDT', label: 'SDT =', val: this.bondWs.SDT, editable: true },
          { key: 'CPN', label: 'CPN =', val: this.bondWs.CPN, editable: true },
          { key: 'RDT', label: 'RDT =', val: this.bondWs.RDT, editable: true },
          { key: 'RV', label: 'RV =', val: this.bondWs.RV, editable: true },
          { key: 'DAY', label: this.bondWs.use360 ? '360' : 'ACT', textOnly: true, toggleable: true },
          { key: 'FQ', label: this.bondWs.freq === 1 ? '1/Y' : '2/Y', textOnly: true, toggleable: true },
          { key: 'YLD', label: 'YLD =', val: this.bondWs.YLD, editable: true, computable: true },
          { key: 'PRI', label: 'PRI =', val: this.bondWs.PRI, editable: true, computable: true },
          { key: 'AI', label: 'AI =', val: this.bondWs.AI, computed: true },
        ];
      }
      if (ws === 'MEM') {
        return this.memories.map((m, i) => ({ key: `M${i}`, label: `M${i} =`, val: m, editable: true, idx: i }));
      }
      if (ws === 'FORMAT') {
        return [
          { key: 'DEC', label: 'DEC =', val: this.dec, editable: true },
          { key: 'ANG', label: this.angleMode, textOnly: true, toggleable: true },
          { key: 'SEP', label: this.numSep === 'US' ? 'US 1,000.00' : 'EU 1.000,00', textOnly: true, toggleable: true },
          { key: 'METH', label: this.calcMethod, textOnly: true, toggleable: true },
        ];
      }
      if (ws === 'RESET') {
        return [{ key: 'RST', label: 'RST ?', textOnly: true }];
      }
      return [];
    }

    loadWorksheetRow() {
      const rows = this.getWorksheetRows();
      if (!rows.length) return;
      if (this.wsIndex < 0) this.wsIndex = rows.length - 1;
      if (this.wsIndex >= rows.length) this.wsIndex = 0;
      const row = rows[this.wsIndex];
      this.isTyping = false;
      this.entryStr = '';
      this.promptLabel = row.label;
      this.computedFlag = Boolean(row.computed);
      if (!row.textOnly) {
        this.currentValue = Number.isFinite(row.val) ? row.val : 0;
      }
      if (row.toggleable) {
        this.statusHint = `${this.activeWorksheet} Worksheet · Press [2ND] [SET] to toggle · [↑]/[↓] navigate`;
      } else if (row.computable && row.editable) {
        this.statusHint = `${this.activeWorksheet} Worksheet · Type + [ENTER] to store, or press [CPT] to solve`;
      } else if (row.computable) {
        this.statusHint = `${this.activeWorksheet} Worksheet · Press [CPT] to compute ${row.key}`;
      } else {
        this.statusHint = `${this.activeWorksheet} Worksheet · Type + [ENTER] to store · [↑]/[↓] scroll · [2ND] [QUIT] exit`;
      }
    }

    stepWorksheet(delta) {
      this.isTyping = false;
      this.entryStr = '';
      if (this.activeWorksheet === 'CF' && delta > 0) {
        const rows = this.getWorksheetRows();
        if (this.wsIndex === rows.length - 1 && this.cf.items.length < 32) {
          const lastItem = this.cf.items[this.cf.items.length - 1];
          if (Math.abs(lastItem.c) > 1e-15 || this.cf.items.length === 1) {
            this.cf.items.push({ c: 0, f: 1 });
          }
        }
      }
      if (this.activeWorksheet === 'DATA' && delta > 0) {
        const rows = this.getWorksheetRows();
        if (this.wsIndex === rows.length - 1 && this.dataWs.pairs.length < 50) {
          if (this.dataWs.pairs[this.dataWs.pairs.length - 1].used) {
            this.dataWs.pairs.push({ x: 0, y: 0, used: false });
          }
        }
      }
      const rows = this.getWorksheetRows();
      this.wsIndex = (this.wsIndex + delta + rows.length) % rows.length;
      this.loadWorksheetRow();
    }

    storeActiveWorksheetRow() {
      const ws = this.activeWorksheet;
      if (ws === 'RESET') {
        this.resetAll(false);
        this.promptLabel = 'RST';
        this.currentValue = 0;
        this.statusHint = 'Calculator reset to defaults';
        return;
      }
      const rows = this.getWorksheetRows();
      const row = rows[this.wsIndex];
      if (!row || !row.editable) return;

      const val = this.getEntryValue();
      this.isTyping = false;
      this.entryStr = '';

      if (ws === 'PY') {
        if (val <= 0) { this.errorCode = 1; return; }
        if (row.key === 'PY') { this.tvm.PY = val; this.tvm.CY = val; }
        else this.tvm.CY = val;
      } else if (ws === 'AMORT') {
        if (val < 1) { this.errorCode = 1; return; }
        this.amort[row.key] = Math.round(val);
      } else if (ws === 'CF') {
        if (row.key === 'CF0') this.cf.cf0 = val;
        else if (row.key.startsWith('C_')) this.cf.items[row.itemIdx].c = val;
        else if (row.key.startsWith('F_')) {
          if (val < 1 || Math.floor(val) !== val) { this.errorCode = 1; return; }
          this.cf.items[row.itemIdx].f = val;
        }
      } else if (ws === 'NPV' && row.key === 'I') {
        this.cf.I = val;
      } else if (ws === 'ICONV') {
        if (row.key === 'CY' && val <= 0) { this.errorCode = 1; return; }
        this.iconv[row.key] = val;
      } else if (ws === 'DATA') {
        const p = this.dataWs.pairs[row.idx];
        p.used = true;
        if (row.key.startsWith('X_')) p.x = val;
        else p.y = val;
      } else if (ws === 'DATE') {
        this.dateWs[row.key] = val;
      } else if (ws === 'PCTCH') {
        this.pctChWs[row.key] = val;
      } else if (ws === 'PROFIT') {
        this.profitWs[row.key] = val;
      } else if (ws === 'BRKEVN') {
        this.brkevnWs[row.key] = val;
      } else if (ws === 'DEPR') {
        this.deprWs[row.key] = val;
      } else if (ws === 'BOND') {
        this.bondWs[row.key] = val;
      } else if (ws === 'MEM') {
        this.memories[row.idx] = val;
      } else if (ws === 'FORMAT' && row.key === 'DEC') {
        const d = Math.max(0, Math.min(9, Math.floor(val)));
        this.dec = d;
      }

      this.loadWorksheetRow();
      this.statusHint = `Confirmed ${row.label} ${this.formatNumber(this.currentValue)} · Press [↓] for next`;
    }

    toggleWorksheetSetting() {
      const ws = this.activeWorksheet;
      const rows = this.getWorksheetRows();
      const row = rows[this.wsIndex];
      if (!row || !row.toggleable) return;

      if (ws === 'BGN') this.tvm.bgn = !this.tvm.bgn;
      else if (ws === 'STAT') {
        const modes = ['LIN', '1-V'];
        this.dataWs.model = modes[(modes.indexOf(this.dataWs.model) + 1) % modes.length];
      } else if (ws === 'DATE') this.dateWs.use360 = !this.dateWs.use360;
      else if (ws === 'DEPR') {
        const m = ['SL', 'SYD', 'DB'];
        this.deprWs.method = m[(m.indexOf(this.deprWs.method) + 1) % m.length];
      } else if (ws === 'BOND') {
        if (row.key === 'DAY') this.bondWs.use360 = !this.bondWs.use360;
        if (row.key === 'FQ') this.bondWs.freq = this.bondWs.freq === 2 ? 1 : 2;
      } else if (ws === 'FORMAT') {
        if (row.key === 'ANG') this.angleMode = this.angleMode === 'DEG' ? 'RAD' : 'DEG';
        if (row.key === 'SEP') this.numSep = this.numSep === 'US' ? 'EU' : 'US';
        if (row.key === 'METH') this.calcMethod = this.calcMethod === 'AOS' ? 'Chn' : 'AOS';
      }
      this.loadWorksheetRow();
    }

    computeActiveWorksheetRow() {
      const ws = this.activeWorksheet;
      const rows = this.getWorksheetRows();
      const row = rows[this.wsIndex];
      if (!row || !row.computable) return;

      if (ws === 'NPV') {
        const st = expandCashFlows(this.cf);
        const npv = calcNPV(st, this.cf.I);
        if (!Number.isFinite(npv)) { this.errorCode = 5; return; }
        this.cf.npv = npv;
        const nPeriods = Math.max(0, st.length - 1);
        this.cf.nfv = npv * Math.pow(1 + this.cf.I / 100, nPeriods);
        this.currentValue = row.key === 'NPV' ? this.cf.npv : this.cf.nfv;
        this.computedFlag = true;
        this.lastAns = this.currentValue;
        return;
      }

      if (ws === 'IRR') {
        const st = expandCashFlows(this.cf);
        if (row.key === 'IRR') {
          const out = calcIRR(st);
          if (out.error) { this.errorCode = out.error; return; }
          this.cf.irr = out.value;
          this.currentValue = out.value;
        } else if (row.key === 'PB') {
          const out = calcPayback(st, 0);
          if (out.error) { this.errorCode = out.error; return; }
          this.cf.pb = out.value;
          this.currentValue = out.value;
        } else if (row.key === 'DPB') {
          const out = calcPayback(st, this.cf.I);
          if (out.error) { this.errorCode = out.error; return; }
          this.cf.dpb = out.value;
          this.currentValue = out.value;
        }
        this.computedFlag = true;
        this.lastAns = this.currentValue;
        return;
      }

      if (ws === 'ICONV') {
        const cy = Math.max(1e-6, this.iconv.CY);
        if (row.key === 'EFF') {
          this.iconv.EFF = (Math.pow(1 + (this.iconv.NOM / 100) / cy, cy) - 1) * 100;
          this.currentValue = this.iconv.EFF;
        } else if (row.key === 'NOM') {
          this.iconv.NOM = cy * (Math.pow(1 + this.iconv.EFF / 100, 1 / cy) - 1) * 100;
          this.currentValue = this.iconv.NOM;
        }
        this.computedFlag = true;
        this.lastAns = this.currentValue;
        return;
      }

      if (ws === 'DATE') {
        if (row.key === 'DBD') {
          const d1 = parseBaDate(this.dateWs.DT1);
          const d2 = parseBaDate(this.dateWs.DT2);
          const diff = daysBetweenDates(d1, d2, this.dateWs.use360);
          if (!Number.isFinite(diff)) { this.errorCode = 1; return; }
          this.dateWs.DBD = diff;
          this.currentValue = diff;
        } else if (row.key === 'DT2') {
          const d1 = parseBaDate(this.dateWs.DT1);
          if (!d1) { this.errorCode = 1; return; }
          const next = new Date(d1.utc.getTime() + Math.round(this.dateWs.DBD) * 86400000);
          this.dateWs.DT2 = encodeBaDate(next);
          this.currentValue = this.dateWs.DT2;
        }
        this.computedFlag = true;
        return;
      }

      if (ws === 'PCTCH') {
        const { OLD, NEW, PCH, NPD } = this.pctChWs;
        const n = Math.max(1e-6, NPD);
        if (row.key === 'PCH') {
          if (Math.abs(OLD) < 1e-15 || NEW / OLD < 0) { this.errorCode = 1; return; }
          this.pctChWs.PCH = (Math.pow(NEW / OLD, 1 / n) - 1) * 100;
          this.currentValue = this.pctChWs.PCH;
        } else if (row.key === 'NEW') {
          this.pctChWs.NEW = OLD * Math.pow(1 + PCH / 100, n);
          this.currentValue = this.pctChWs.NEW;
        } else if (row.key === 'OLD') {
          this.pctChWs.OLD = NEW / Math.pow(1 + PCH / 100, n);
          this.currentValue = this.pctChWs.OLD;
        }
        this.computedFlag = true;
        return;
      }

      if (ws === 'PROFIT') {
        const { CST, SEL, MAR } = this.profitWs;
        if (row.key === 'MAR') {
          if (Math.abs(SEL) < 1e-15) { this.errorCode = 2; return; }
          this.profitWs.MAR = ((SEL - CST) / SEL) * 100;
          this.currentValue = this.profitWs.MAR;
        } else if (row.key === 'SEL') {
          this.profitWs.SEL = CST / (1 - MAR / 100);
          this.currentValue = this.profitWs.SEL;
        } else if (row.key === 'CST') {
          this.profitWs.CST = SEL * (1 - MAR / 100);
          this.currentValue = this.profitWs.CST;
        }
        this.computedFlag = true;
        return;
      }

      if (ws === 'BRKEVN') {
        const { FC, VC, P, PFT, Q } = this.brkevnWs;
        if (row.key === 'Q') {
          if (Math.abs(P - VC) < 1e-15) { this.errorCode = 2; return; }
          this.brkevnWs.Q = (FC + PFT) / (P - VC);
        } else if (row.key === 'PFT') {
          this.brkevnWs.PFT = (P - VC) * Q - FC;
        } else if (row.key === 'FC') {
          this.brkevnWs.FC = (P - VC) * Q - PFT;
        } else if (row.key === 'P') {
          if (Math.abs(Q) < 1e-15) { this.errorCode = 2; return; }
          this.brkevnWs.P = VC + (FC + PFT) / Q;
        } else if (row.key === 'VC') {
          if (Math.abs(Q) < 1e-15) { this.errorCode = 2; return; }
          this.brkevnWs.VC = P - (FC + PFT) / Q;
        }
        this.currentValue = this.brkevnWs[row.key];
        this.computedFlag = true;
        return;
      }

      if (ws === 'BOND') {
        this.computeBondRow(row.key);
      }
    }

    computeStats() {
      const used = this.dataWs.pairs.filter(p => p.used);
      const n = used.length;
      if (n === 0) return { n: 0, meanX: 0, Sx: 0, popX: 0, meanY: 0, Sy: 0, popY: 0, a: 0, b: 0, r: 0 };
      const xs = used.map(p => p.x);
      const ys = used.map(p => p.y);
      const meanX = xs.reduce((a, b) => a + b, 0) / n;
      const meanY = ys.reduce((a, b) => a + b, 0) / n;
      const ssX = xs.reduce((acc, v) => acc + Math.pow(v - meanX, 2), 0);
      const ssY = ys.reduce((acc, v) => acc + Math.pow(v - meanY, 2), 0);
      const ssXY = used.reduce((acc, p) => acc + (p.x - meanX) * (p.y - meanY), 0);
      const popX = Math.sqrt(ssX / n);
      const popY = Math.sqrt(ssY / n);
      const Sx = n > 1 ? Math.sqrt(ssX / (n - 1)) : 0;
      const Sy = n > 1 ? Math.sqrt(ssY / (n - 1)) : 0;
      const b = ssX > 1e-15 ? ssXY / ssX : 0;
      const a = meanY - b * meanX;
      const r = (ssX > 1e-15 && ssY > 1e-15) ? ssXY / Math.sqrt(ssX * ssY) : 0;
      return { n, meanX, Sx, popX, meanY, Sy, popY, a, b, r };
    }

    computeDepr() {
      const { method, dbRate, LIF, CST, SAL, YR } = this.deprWs;
      const life = Math.max(1, Math.round(LIF));
      const yr = Math.max(1, Math.round(YR));
      const depreciable = Math.max(0, CST - SAL);
      let rbv = CST;
      let dep = 0;
      for (let t = 1; t <= yr; t++) {
        if (t > life) { dep = 0; break; }
        if (method === 'SL') {
          dep = depreciable / life;
        } else if (method === 'SYD') {
          const syd = (life * (life + 1)) / 2;
          dep = depreciable * ((life - t + 1) / syd);
        } else {
          const rate = (dbRate / 100) / life;
          dep = Math.max(0, Math.min(rbv - SAL, rbv * rate));
        }
        rbv -= dep;
      }
      return { DEP: dep, RBV: rbv, RDV: Math.max(0, rbv - SAL) };
    }

    computeBondRow(targetKey) {
      const sdt = parseBaDate(this.bondWs.SDT);
      const rdt = parseBaDate(this.bondWs.RDT);
      if (!sdt || !rdt || rdt.utc <= sdt.utc) { this.errorCode = 1; return; }
      const days = daysBetweenDates(sdt, rdt, this.bondWs.use360);
      const daysPerYear = this.bondWs.use360 ? 360 : 365;
      const fq = this.bondWs.freq;
      const daysPerPeriod = daysPerYear / fq;
      const exactPeriods = days / daysPerPeriod;
      const nRem = Math.max(1, Math.ceil(exactPeriods - 1e-9));
      const fracElapsed = nRem - exactPeriods; // fraction of current coupon period accrued
      const cpnPerPeriod = this.bondWs.CPN / fq;
      const ai = cpnPerPeriod * Math.max(0, fracElapsed);
      this.bondWs.AI = ai;

      const priceFromYield = yldPct => {
        const y = (yldPct / 100) / fq;
        const w = exactPeriods - (nRem - 1); // fraction to next coupon
        let dirty = 0;
        for (let k = 1; k <= nRem; k++) {
          dirty += cpnPerPeriod / Math.pow(1 + y, k - 1 + w);
        }
        dirty += this.bondWs.RV / Math.pow(1 + y, nRem - 1 + w);
        return dirty - ai;
      };

      if (targetKey === 'PRI') {
        this.bondWs.PRI = priceFromYield(this.bondWs.YLD);
        this.currentValue = this.bondWs.PRI;
        this.computedFlag = true;
      } else if (targetKey === 'YLD') {
        let lo = -50, hi = 200;
        for (let iter = 0; iter < 80; iter++) {
          const mid = 0.5 * (lo + hi);
          if (priceFromYield(mid) > this.bondWs.PRI) lo = mid;
          else hi = mid;
        }
        this.bondWs.YLD = 0.5 * (lo + hi);
        this.currentValue = this.bondWs.YLD;
        this.computedFlag = true;
      }
    }

    clearActiveWorksheet() {
      const ws = this.activeWorksheet;
      if (ws === 'CF') {
        this.cf = { cf0: 0, items: [{ c: 0, f: 1 }], I: 0, npv: 0, nfv: 0, irr: 0, pb: 0, dpb: 0 };
      } else if (ws === 'ICONV') {
        this.iconv = { NOM: 0, EFF: 0, CY: 1 };
      } else if (ws === 'DATA' || ws === 'STAT') {
        this.dataWs.pairs = [{ x: 0, y: 0, used: false }];
      } else if (ws === 'MEM') {
        this.memories.fill(0);
      } else if (ws === 'AMORT') {
        this.amort = { P1: 1, P2: 1 };
      } else if (ws === 'PCTCH') {
        this.pctChWs = { OLD: 0, NEW: 0, PCH: 0, NPD: 1 };
      } else if (ws === 'PROFIT') {
        this.profitWs = { CST: 0, SEL: 0, MAR: 0 };
      } else if (ws === 'BRKEVN') {
        this.brkevnWs = { FC: 0, VC: 0, P: 0, PFT: 0, Q: 0 };
      }
      this.wsIndex = 0;
      if (ws) {
        this.loadWorksheetRow();
        this.statusHint = `Cleared ${ws} worksheet`;
      }
    }

    insertWorksheetItem() {
      if (this.activeWorksheet === 'CF' && this.wsIndex >= 1 && this.cf.items.length < 32) {
        const idx = Math.floor((this.wsIndex - 1) / 2);
        this.cf.items.splice(idx, 0, { c: 0, f: 1 });
        this.loadWorksheetRow();
      } else if (this.activeWorksheet === 'DATA' && this.dataWs.pairs.length < 50) {
        const step = this.dataWs.model === '1-V' ? 1 : 2;
        const idx = Math.floor(this.wsIndex / step);
        this.dataWs.pairs.splice(idx, 0, { x: 0, y: 0, used: true });
        this.loadWorksheetRow();
      }
    }

    deleteWorksheetItem() {
      if (this.activeWorksheet === 'CF' && this.wsIndex >= 1 && this.cf.items.length > 1) {
        const idx = Math.floor((this.wsIndex - 1) / 2);
        this.cf.items.splice(idx, 1);
        this.wsIndex = Math.min(this.wsIndex, this.getWorksheetRows().length - 1);
        this.loadWorksheetRow();
      } else if (this.activeWorksheet === 'DATA' && this.dataWs.pairs.length > 1) {
        const step = this.dataWs.model === '1-V' ? 1 : 2;
        const idx = Math.floor(this.wsIndex / step);
        this.dataWs.pairs.splice(idx, 1);
        this.wsIndex = Math.min(this.wsIndex, this.getWorksheetRows().length - 1);
        this.loadWorksheetRow();
      }
    }

    // ========================================================================
    // Snapshot for LCD Rendering
    // ========================================================================
    getLcdState() {
      if (!this.powerOn) {
        return { powerOn: false, badges: [], prompt: '', main: '', statusHint: 'Calculator OFF — press [ON/OFF] to wake' };
      }
      const badges = [];
      if (this.second) badges.push('2ND');
      if (this.inv) badges.push('INV');
      if (this.hyp) badges.push('HYP');
      if (this.cpt) badges.push('CPT');
      if (this.activeWorksheet && this.isTyping) badges.push('ENTER');
      const rows = this.activeWorksheet ? this.getWorksheetRows() : [];
      const curRow = rows[this.wsIndex];
      if (curRow?.toggleable) badges.push('SET');
      if (this.tvm.bgn) badges.push('BGN');
      if (this.memories.some(v => Math.abs(v) > 1e-15)) badges.push('M');
      badges.push(this.angleMode);
      badges.push(this.calcMethod);

      if (this.errorCode !== null) {
        return {
          powerOn: true,
          badges,
          prompt: 'ERR',
          computed: false,
          main: `Error ${this.errorCode}`,
          statusHint: this.statusHint,
        };
      }

      if (curRow?.textOnly) {
        return {
          powerOn: true,
          badges,
          prompt: '',
          computed: false,
          main: curRow.label,
          statusHint: this.statusHint,
        };
      }

      const mainStr = this.isTyping ? this.entryStr : this.formatNumber(this.currentValue);
      return {
        powerOn: true,
        badges,
        prompt: this.promptLabel,
        computed: this.computedFlag,
        main: mainStr,
        statusHint: this.statusHint,
      };
    }
  }

  // Singleton instance shared across full-page Lab & CBT Mock Popup Modal!
  const sharedEngine = new BAIIPlusEngine();

  // ==========================================================================
  // DOM Renderer — Compact Handheld Unit + Full Interactive CFA Lab
  // ==========================================================================

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderHandheldHtml(prefix) {
    const keysHtml = KEYPAD_LAYOUT.map(k => {
      const style = k.rowSpan
        ? `grid-column: ${k.col}; grid-row: ${k.row} / span ${k.rowSpan};`
        : `grid-column: ${k.col}; grid-row: ${k.row};`;
      return `
        <div class="ba2-key-cell ${k.rowSpan ? 'ba2-tall-cell' : ''}" style="${style}">
          <span class="ba2-sec-lbl">${esc(k.sec)}</span>
          <button type="button" class="ba2-key ba2-key-${k.kind} ${k.rowSpan ? 'ba2-key-tall' : ''}" data-bakey="${k.id}" aria-label="${esc(k.primary)}${k.sec ? ' / 2ND ' + esc(k.sec) : ''}">
            ${esc(k.primary)}
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="ba2-chassis" id="${prefix}-chassis">
        <div class="ba2-bezel-top">
          <div>
            <div class="ba2-brand-name">BA II <span style="font-weight:500;">Plus</span> <span class="ba2-pro-tag">PROFESSIONAL</span></div>
            <div class="ba2-sub-brand">TEXAS INSTRUMENTS · BUSINESS ANALYST</div>
          </div>
          <button type="button" class="ba2-audio-pill" id="${prefix}-sound-btn" title="Toggle tactile key click sound">🔇 Click</button>
        </div>

        <div class="ba2-lcd-frame" id="${prefix}-lcd">
          <div class="ba2-lcd-annunciators" id="${prefix}-badges"></div>
          <div class="ba2-lcd-main-row">
            <span class="ba2-lcd-prompt" id="${prefix}-prompt"></span>
            <span class="ba2-lcd-star" id="${prefix}-star"></span>
            <span class="ba2-lcd-digits" id="${prefix}-digits">0.0000</span>
          </div>
        </div>

        <div class="ba2-status-strip" id="${prefix}-hint">Standard AOS Mode</div>

        <div class="ba2-keypad-grid" id="${prefix}-grid">
          ${keysHtml}
        </div>
      </div>
    `;
  }

  function bindHandheldDom(host, prefix, engine, onUpdateExtra) {
    const updateLcd = () => {
      const st = engine.getLcdState();
      const lcdEl = host.querySelector(`#${prefix}-lcd`);
      const badgesEl = host.querySelector(`#${prefix}-badges`);
      const promptEl = host.querySelector(`#${prefix}-prompt`);
      const starEl = host.querySelector(`#${prefix}-star`);
      const digitsEl = host.querySelector(`#${prefix}-digits`);
      const hintEl = host.querySelector(`#${prefix}-hint`);
      const sndBtn = host.querySelector(`#${prefix}-sound-btn`);
      if (!lcdEl) return;

      lcdEl.classList.toggle('is-off', !st.powerOn);
      badgesEl.innerHTML = ['2ND', 'INV', 'HYP', 'CPT', 'ENTER', 'SET', 'BGN', 'M', st.badges.includes('RAD') ? 'RAD' : 'DEG', engine.calcMethod]
        .map(b => `<span class="ba2-ann ${st.badges.includes(b) ? 'on' : ''}">${b}</span>`)
        .join('');
      promptEl.textContent = st.prompt || '';
      starEl.textContent = st.computed ? '*' : '';
      digitsEl.textContent = st.main;
      if (hintEl) hintEl.textContent = st.statusHint || '';
      if (sndBtn) sndBtn.textContent = engine.soundEnabled ? '🔊 Click' : '🔇 Click';
      if (onUpdateExtra) onUpdateExtra();
    };

    host.querySelectorAll('[data-bakey]').forEach(btn => {
      btn.addEventListener('click', () => {
        const kid = btn.getAttribute('data-bakey');
        engine.stopAutoReplay();
        engine.pressKey(kid);
      });
    });

    host.querySelector(`#${prefix}-sound-btn`)?.addEventListener('click', () => {
      engine.soundEnabled = !engine.soundEnabled;
      updateLcd();
    });

    const unsub = engine.subscribe(updateLcd);
    updateLcd();
    return unsub;
  }

  // Mount Compact Calculator inside Floating Modal or Toolkit
  function mountCompactCalculator(host) {
    if (!host) return;
    if (host._baUnsub) host._baUnsub();
    host.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; gap:10px;">
        ${renderHandheldHtml('modal-ba2')}
        <div class="ba2-mini-tape" id="modal-ba2-tape"></div>
      </div>
    `;
    host._baUnsub = bindHandheldDom(host, 'modal-ba2', sharedEngine, () => {
      const tapeEl = host.querySelector('#modal-ba2-tape');
      if (!tapeEl) return;
      const recent = sharedEngine.keyTape.slice(-12);
      tapeEl.innerHTML = recent.length
        ? `<span style="color:var(--text-muted); font-size:11px;">Recent keys:</span> ` +
          recent.map(t => `<span class="ba2-tape-chip ${t.isSec ? 'is-sec' : ''}">${esc(t.label)}</span>`).join('')
        : `<span style="color:var(--text-muted); font-size:11px;">Tip: Registers persist while switching Mock / Practice questions!</span>`;
    });
  }

  // Mount Full Dedicated Top-Level "TI BA II+ Lab" Page
  let labActiveTab = 'drills';

  function mountFullCalculatorLab(host, annotateFn) {
    if (!host) return;
    if (host._baUnsub) host._baUnsub();
    const ann = typeof annotateFn === 'function' ? annotateFn : esc;

    host.innerHTML = `
      <div class="page-header">
        <div>
          <div class="eyebrow">CFA Designated Calculator Simulator · Hardware-Accurate 44-Key State Machine</div>
          <h1 class="page-title">TI BA II Plus Professional Lab</h1>
          <p class="page-desc">Authentic key-for-key emulation of <strong>TVM</strong>, <strong>Cash Flow (CF / NPV / NFV / IRR / PB / DPB)</strong>, <strong>Amortization</strong>, <strong>ICONV</strong>, <strong>DATA / STAT</strong>, <strong>BOND</strong>, <strong>DEPR</strong>, <strong>DATE</strong>, and <strong>AOS / Chn</strong> precedence — with live register inspection and auto-replaying CFA exam drills.</p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-sm" id="ba2-btn-cfa-preset">⚡ Apply CFA Exam Preset (DEC=9 · AOS · P/Y=1)</button>
          <button type="button" class="btn btn-sm" id="ba2-btn-full-reset">↺ Factory Reset</button>
        </div>
      </div>

      <div class="ba2-lab-grid">
        <div class="ba2-left-stage">
          ${renderHandheldHtml('lab-ba2')}
          <div class="surface-panel" style="margin-top:14px; margin-bottom:0; padding:14px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong style="font-size:12.5px; text-transform:uppercase; letter-spacing:0.05em; color:var(--text-muted);">Live Keystroke Tape</strong>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn btn-sm" id="ba2-copy-tape" style="padding:3px 8px; font-size:11.5px;">Copy Sequence</button>
                <button type="button" class="btn btn-sm" id="ba2-clr-tape" style="padding:3px 8px; font-size:11.5px;">Clear Tape</button>
              </div>
            </div>
            <div class="ba2-tape-box" id="lab-ba2-tape"></div>
          </div>
        </div>

        <div class="ba2-right-stage">
          <div class="subtabs" id="ba2-lab-tabs">
            <button type="button" class="subtab-btn ${labActiveTab === 'drills' ? 'active' : ''}" data-latab="drills">🎯 Guided CFA Drills (6)</button>
            <button type="button" class="subtab-btn ${labActiveTab === 'registers' ? 'active' : ''}" data-latab="registers">📟 Live Registers (TVM · CF · MEM)</button>
            <button type="button" class="subtab-btn ${labActiveTab === 'guide' ? 'active' : ''}" data-latab="guide">📖 Key &amp; Worksheet Guide</button>
          </div>

          <div id="ba2-lab-panel-body"></div>
        </div>
      </div>
    `;

    const renderSidePanel = () => {
      const panel = host.querySelector('#ba2-lab-panel-body');
      if (!panel) return;

      if (labActiveTab === 'drills') {
        panel.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:14px;">
            ${GUIDED_DRILLS.map(d => `
              <article class="surface-panel" style="margin-bottom:0; padding:18px 20px;">
                <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                  <span class="badge badge-brand">${esc(d.badge)}</span>
                  <span class="mono" style="font-size:12px; font-weight:700; color:var(--success);">Target: ${esc(d.expected)}</span>
                </div>
                <h3 style="margin:0 0 6px; font-size:16px;">${esc(d.title)}</h3>
                <p style="margin:0 0 10px; font-size:13.5px; color:var(--text-secondary); line-height:1.55;">${ann(d.problem)}</p>
                <div class="formula-item" style="margin-bottom:12px; font-size:12px;">${esc(d.stepsNote)}</div>
                <div style="display:flex; flex-wrap:wrap; gap:8px;">
                  <button type="button" class="btn btn-primary btn-sm" data-playdrill="${d.id}">▶ Auto-Play Keystrokes on Calculator</button>
                </div>
              </article>
            `).join('')}
          </div>
        `;
        panel.querySelectorAll('[data-playdrill]').forEach(btn => {
          btn.addEventListener('click', () => {
            const drill = GUIDED_DRILLS.find(x => x.id === btn.getAttribute('data-playdrill'));
            if (!drill) return;
            sharedEngine.keyTape = [];
            sharedEngine.activeWorksheet = null;
            sharedEngine.errorCode = null;
            sharedEngine.autoReplayKeys(drill.keys, (activeKeyId) => {
              host.querySelectorAll('[data-bakey]').forEach(kb => {
                kb.classList.toggle('is-replaying', kb.getAttribute('data-bakey') === activeKeyId);
              });
            });
          });
        });
      } else if (labActiveTab === 'registers') {
        const t = sharedEngine.tvm;
        panel.innerHTML = `
          <div class="surface-panel" style="margin-bottom:16px;">
            <div class="panel-head" style="margin-bottom:10px;">
              <h3 class="panel-title">Time Value of Money (TVM) Registers</h3>
              <span class="badge ${t.bgn ? 'badge-gold' : 'badge-brand'}">${t.bgn ? 'BGN (Annuity Due)' : 'END (Ordinary Annuity)'} · P/Y=${t.PY} · C/Y=${t.CY}</span>
            </div>
            <div class="ba2-reg-grid">
              ${[
                ['N', t.N],
                ['I/Y %', t.IY],
                ['PV', t.PV],
                ['PMT', t.PMT],
                ['FV', t.FV],
              ].map(([k, v]) => `
                <div class="ba2-reg-card">
                  <div class="ba2-reg-lbl">${k}</div>
                  <div class="ba2-reg-val mono">${esc(sharedEngine.formatNumber(v))}</div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="surface-panel" style="margin-bottom:16px;">
            <div class="panel-head" style="margin-bottom:10px;">
              <h3 class="panel-title">Cash Flow Stream (CF / NPV / IRR)</h3>
              <span class="mono" style="font-size:12px; color:var(--text-secondary);">I = ${esc(sharedEngine.formatNumber(sharedEngine.cf.I))}%</span>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Register</th><th>Cash Flow Amount</th><th>Frequency (Fnn)</th></tr></thead>
                <tbody>
                  <tr><td class="mono"><strong>CF0</strong></td><td class="mono">${esc(sharedEngine.formatNumber(sharedEngine.cf.cf0))}</td><td class="mono">1 (t = 0)</td></tr>
                  ${sharedEngine.cf.items.map((it, idx) => `
                    <tr>
                      <td class="mono">C${String(idx + 1).padStart(2, '0')}</td>
                      <td class="mono">${esc(sharedEngine.formatNumber(it.c))}</td>
                      <td class="mono">F${String(idx + 1).padStart(2, '0')} = ${it.f}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="surface-panel" style="margin-bottom:0;">
            <div class="panel-head" style="margin-bottom:10px;">
              <h3 class="panel-title">10 Memory Registers (STO / RCL 0–9)</h3>
              <span style="font-size:12px; color:var(--text-muted);">DEC = ${sharedEngine.dec === 9 ? '9 (Floating)' : sharedEngine.dec} · ${sharedEngine.calcMethod}</span>
            </div>
            <div class="ba2-reg-grid">
              ${sharedEngine.memories.map((m, idx) => `
                <div class="ba2-reg-card">
                  <div class="ba2-reg-lbl">M${idx}</div>
                  <div class="ba2-reg-val mono">${esc(sharedEngine.formatNumber(m))}</div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      } else {
        panel.innerHTML = `
          <div class="surface-panel" style="margin-bottom:16px;">
            <div class="panel-head" style="margin-bottom:8px;">
              <h3 class="panel-title">Desktop Physical Keyboard Shortcuts</h3>
            </div>
            <p style="margin:0; font-size:13px; color:var(--text-secondary); line-height:1.6;">
              Digits <code>0–9</code> &amp; <code>.</code> · Operators <code>+</code> <code>-</code> <code>*</code> <code>/</code> <code>^</code> <code>(</code> <code>)</code> · <code>Enter</code> (= or Worksheet ENTER) · <code>Backspace</code> (→) · <code>Escape</code> (CE|C) · <code>S</code> (2ND) · <code>C</code> (CPT) · <code>N</code> <code>I</code> <code>P</code> <code>M</code> <code>F</code> (TVM row) · <code>↑</code> / <code>↓</code> (scroll worksheet).
            </p>
          </div>
          <div class="surface-panel" style="margin-bottom:0;">
            <div class="panel-head" style="margin-bottom:10px;">
              <h3 class="panel-title">CFA Level I BA II Plus Master Reference</h3>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Keystroke</th><th>Topic</th><th>Operational Logic &amp; Exam Tip</th></tr></thead>
                <tbody>
                  ${KEY_REFERENCE.map(r => `
                    <tr>
                      <td class="mono" style="white-space:nowrap; font-weight:700;">${esc(r.key)}</td>
                      <td><span class="badge badge-brand">${esc(r.topic)}</span></td>
                      <td style="font-size:13px; color:var(--text-secondary);">${ann(r.desc)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    };

    const updateTapeAndRegs = () => {
      const tapeEl = host.querySelector('#lab-ba2-tape');
      if (tapeEl) {
        tapeEl.innerHTML = sharedEngine.keyTape.length
          ? sharedEngine.keyTape.map(t => `<span class="ba2-tape-chip ${t.isSec ? 'is-sec' : ''}">${esc(t.label)}</span>`).join('')
          : `<span style="color:var(--text-muted); font-size:12.5px;">Press any calculator button or launch a Guided CFA Drill on the right…</span>`;
      }
      if (labActiveTab === 'registers') renderSidePanel();
    };

    host._baUnsub = bindHandheldDom(host, 'lab-ba2', sharedEngine, updateTapeAndRegs);
    renderSidePanel();

    host.querySelectorAll('[data-latab]').forEach(btn => {
      btn.addEventListener('click', () => {
        labActiveTab = btn.getAttribute('data-latab');
        host.querySelectorAll('[data-latab]').forEach(b => b.classList.toggle('active', b === btn));
        renderSidePanel();
      });
    });

    host.querySelector('#ba2-btn-cfa-preset')?.addEventListener('click', () => {
      sharedEngine.stopAutoReplay();
      sharedEngine.dec = 9;
      sharedEngine.calcMethod = 'AOS';
      sharedEngine.tvm.PY = 1;
      sharedEngine.tvm.CY = 1;
      sharedEngine.tvm.bgn = false;
      sharedEngine.activeWorksheet = null;
      sharedEngine.errorCode = null;
      sharedEngine.statusHint = 'Applied CFA Exam Preset: DEC=9 (Floating), AOS, P/Y=1, C/Y=1, END';
      sharedEngine.emit();
    });

    host.querySelector('#ba2-btn-full-reset')?.addEventListener('click', () => {
      sharedEngine.stopAutoReplay();
      sharedEngine.resetAll(true);
      sharedEngine.emit();
    });

    host.querySelector('#ba2-clr-tape')?.addEventListener('click', () => {
      sharedEngine.keyTape = [];
      updateTapeAndRegs();
    });

    host.querySelector('#ba2-copy-tape')?.addEventListener('click', () => {
      const txt = sharedEngine.keyTape.map(t => `[${t.label}]`).join(' ');
      if (txt && global.navigator?.clipboard) {
        global.navigator.clipboard.writeText(txt).catch(() => {});
      }
    });
  }

  // Physical Keyboard Mapper (active when Calculator Modal is open or View === 'calculator')
  function handlePhysicalKeyEvent(e) {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(global.document?.activeElement?.tagName)) return false;
    if (e.metaKey || e.ctrlKey || e.altKey) return false;

    const k = e.key;
    const map = {
      '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
      '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
      '.': 'DOT', '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV',
      '^': 'YX', '%': 'PCT', '(': 'LPAREN', ')': 'RPAREN',
      '=': 'EQ', 'Backspace': 'BACK', 'Escape': 'CEC',
      'ArrowUp': 'UP', 'ArrowDown': 'DOWN',
      's': '2ND', 'S': '2ND',
      'c': 'CPT', 'C': 'CPT',
      'n': 'N', 'N': 'N',
      'i': 'IY', 'I': 'IY',
      'p': 'PV', 'P': 'PV',
      'm': 'PMT', 'M': 'PMT',
      'f': 'FV', 'F': 'FV',
    };
    if (k === 'Enter') {
      e.preventDefault();
      sharedEngine.pressKey(sharedEngine.activeWorksheet ? 'ENTER' : 'EQ');
      return true;
    }
    if (map[k]) {
      e.preventDefault();
      sharedEngine.pressKey(map[k]);
      return true;
    }
    return false;
  }

  global.BAIIPlus = {
    engine: sharedEngine,
    BAIIPlusEngine,
    KEYPAD_LAYOUT,
    GUIDED_DRILLS,
    mountCompactCalculator,
    mountFullCalculatorLab,
    handlePhysicalKeyEvent,
  };
})(typeof window !== 'undefined' ? window : globalThis);
