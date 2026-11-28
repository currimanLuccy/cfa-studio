/* CFA Studio — Diagnostic Engine
 * Parametric question generators with trap-tagged distractors, cheatsheets,
 * and deterministic distractor / input-value reverse diagnosis. */
(function (global) {
  'use strict';
  const R = (a, b) => a + Math.random() * (b - a);
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const rnd = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
  const aPV = (n, r) => (1 - Math.pow(1 + r, -n)) / r;
  const aFV = (n, r) => (Math.pow(1 + r, n) - 1) / r;
  const money = x => '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = x => (x * 100).toFixed(2) + '%';
  const yrs = x => x.toFixed(2) + ' years';
  const num = (x, d = 4) => x.toFixed(d);
  const fmts = { money, pct, yrs, num };

  // BA II Plus key helpers (key ids match ba2plus.js KEYPAD_LAYOUT)
  const kNum = v => { const s = String(Math.abs(+v.toFixed(4))); const k = s.split('').map(c => c === '.' ? 'DOT' : c); if (v < 0) k.push('SIGN'); return k; };
  const CLR = ['2ND', 'FV'];
  const BGN = ['2ND', 'PMT', '2ND', 'ENTER', '2ND', 'CPT'];
  const kv = (v, key) => [...kNum(v), key];

  // ---------------------------------------------------------------- Trap dictionary
  const TRAPS = {
    END_BGN: { zh: 'END / BGN 模式混淆', wrong: '把付款时点放错：期初付款(BGN)按期末(END)算，或反之', fix: '先画时间轴确认第一笔现金流在 t=0 还是 t=1，再设置 2ND→PMT(BGN)', alt: 'BGN 结果 = END 结果 × (1+r)；先用 END 算再乘 (1+r) 检查' },
    DEFER_N: { zh: '递延年金折现期数差一期', wrong: 'END 模式下 PV 落在“第一笔付款前一期”，你却按第一笔付款的时点折现（多折/少折一期）', fix: 'END 模式：首付在 t=k → 年金 PV 在 t=k−1 → 再折现 k−1 期', alt: '换成 BGN 模式：PV 直接落在 t=k，再折现 k 期，避免“前一期”换算' },
    DEFER_BGN_N: { zh: 'BGN 年金后折现期数错误', wrong: 'BGN 模式下 PV 已落在首付时点 t=k，你却只折现 k−1 期', fix: 'BGN → PV 在 t=k → 折现 N=k', alt: '统一口诀：END 折 k−1，BGN 折 k' },
    N_OFF: { zh: '期数 N 差一', wrong: '数付款次数/期限时多数或少数一期', fix: '在时间轴上逐个标出现金流再数 N', alt: '用“付款次数 = 最后一期 − 第一期 + 1”核对' },
    SIMPLE: { zh: '误用单利/线性近似', wrong: '用了 r×n 的单利或线性平均，忽略复利', fix: '复利必须用 (1+r)^n，直接 CPT', alt: '计算器 TVM 五键一次求解，不手写近似' },
    INT_N: { zh: 'N 被过早取整', wrong: '题目允许小数年，你把 N 取整了', fix: '允许 fractional years 时保留 CPT N 的小数', alt: '只有“最少存款次数”类题目才向上取整' },
    MISS_PV: { zh: '漏掉初始本金 PV', wrong: '只算了定期投入 PMT 的终值，忘了初始存款', fix: 'PV 与 PMT 同时输入（同为负号）一次 CPT FV', alt: '分两段：本金复利 + 年金终值，再相加' },
    STAGE_SKIP: { zh: '多阶段未折回中间时点', wrong: '把远期目标金额直接当成付款结束时的 FV', fix: '先把目标折现到最后一笔付款所在时点，再求 PMT', alt: '时间轴分两段：第二段先求 PV，作为第一段的 FV' },
    LINEAR: { zh: '贷款余额按直线法估算', wrong: '用“剩余期数/总期数 × 本金”估算余额', fix: '余额 = 剩余付款的现值：N=剩余期数, CPT PV', alt: '或用 2ND→PV(AMORT) P1=1, P2=k 读取 BAL' },
    AVG_RATE: { zh: '分段利率取平均', wrong: '把不同阶段利率简单平均后统一复利', fix: '逐段复利：FV = PV×(1+r₁)^n₁×(1+r₂)^n₂', alt: '计算器分两次 CPT：第一段 FV 作为第二段 PV' },
    ONE_RATE: { zh: '只用了一个阶段的利率', wrong: '全期使用同一利率', fix: '每段利率只作用于该段期数', alt: '同上，分段计算' },
    NO_COMP: { zh: '忽略复利频率', wrong: '把名义利率直接当作有效年利率', fix: 'EAR = (1 + r/m)^m − 1', alt: 'BA II Plus: 2ND→2(ICONV) 输入 NOM 与 C/Y，CPT EFF' },
    CONT: { zh: '混淆离散与连续复利', wrong: '用了 e^r − 1 (连续复利)', fix: '题目给定 m 次复利时用 (1+r/m)^m − 1', alt: '只有“continuously compounded”才用 e^r' },
    POP_SD: { zh: '样本 vs 总体标准差', wrong: '样本数据除以 n 而不是 n−1', fix: '样本标准差：除以 n−1 (Sx)', alt: '计算器 DATA/STAT 读取 Sx 而不是 σx' },
    MAD: { zh: '用了平均绝对偏差', wrong: '把 MAD 当成标准差', fix: '标准差 = √[Σ(x−x̄)²/(n−1)]', alt: 'STAT 1-V 直接读 Sx' },
    NO_SEMI: { zh: '半年付息未调整期数与利率', wrong: '按年计息：N=年数, I/Y=YTM', fix: '半年付息：N=年数×2, I/Y=YTM/2, PMT=票息/2', alt: '口诀：半年付息“三个都要改”(N×2, I/Y÷2, PMT÷2)' },
    SEMI_PMT: { zh: '半年付息 PMT 未减半', wrong: 'N 与 I/Y 已调整，但 PMT 仍用全年票息', fix: 'PMT = 年票息 / 2', alt: '同上' },
    NO_CONVEX: { zh: '漏掉凸性调整', wrong: '只用了久期项 −ModDur×Δy', fix: '%ΔP ≈ −ModDur×Δy + ½×Convexity×(Δy)²', alt: '凸性项总为正，收益率升/降都使价格更高' },
    MAC_VS_MOD: { zh: '麦考利久期 vs 修正久期', wrong: '直接用 Macaulay Duration 估算价格变化', fix: 'ModDur = MacDur / (1 + y/m)', alt: '先换成修正久期再乘 Δy' },
    FIFO_LIFO: { zh: 'FIFO / LIFO 方向反了', wrong: 'FIFO 下用了最新成本(或 LIFO 下用了最早成本)计入 COGS', fix: 'FIFO：先进先出 → COGS 用最早批次', alt: '列出成本层表，从上(FIFO)或从下(LIFO)扣减' },
    AVG_COST: { zh: '误用加权平均成本', wrong: '用加权平均单位成本计算 COGS', fix: '按题目指定的成本流假设分层扣减', alt: '同上' },
    CROSS_INV: { zh: '交叉汇率乘除反了', wrong: '应相乘却相除（或反之），币种未约掉', fix: '把报价写成分数 A/B × B/C = A/C，让中间币种约掉', alt: '先写单位再算数' },
    FWD_INV: { zh: '远期汇率利率比颠倒', wrong: '用 (1+i_base)/(1+i_price)', fix: 'F(P/B) = S × (1+i_P)/(1+i_B)，分子是报价货币(price)利率', alt: '高利率货币远期贴水：检查方向是否合理' },
    N_SHIFT: { zh: '现金流折现期错位', wrong: '每笔现金流多折现了一期', fix: 'CF_t 折现 t 期，CF0 不折现', alt: '用 CF 工作表：CF0, C01…, NPV I=r, CPT' },
    MISS_CF0: { zh: '漏掉初始投资 CF0', wrong: '只算了未来现金流现值', fix: 'NPV = −CF0 + ΣPV(CF_t)', alt: 'CF 工作表 CF0 输入负数' },
    PRETAX_KD: { zh: '债务成本未税后调整', wrong: '用了税前债务成本', fix: 'WACC 中用 kd×(1−t)', alt: '只有债务成本有税盾' },
    EQ_WEIGHT: { zh: '资本权重错误', wrong: '等权重而非市值权重', fix: '权重 = 各资本市值 / 总市值', alt: '先算权重再加权' },
    D0_D1: { zh: 'GGM 用了 D0 而非 D1', wrong: '分子用当期已付股利 D0', fix: 'V0 = D1/(r−g) = D0×(1+g)/(r−g)', alt: '“just paid”→D0，需乘 (1+g)' },
    GGM_SIGN: { zh: 'GGM 分母符号错误', wrong: '分母用了 r+g', fix: '分母为 r−g 且需 r>g', alt: '' },
    MISS_DIV: { zh: '远期定价漏减股利现值', wrong: '未从现货价中扣除持有期收益', fix: 'F0 = (S0 − PV(D)) × (1+r)^T', alt: '持有收益降低远期价格，成本提高远期价格' },
    FWD_DISC: { zh: '远期价格方向反了', wrong: '对现货价做了折现而非复利', fix: 'F0 = S0 × (1+r)^T', alt: '无套利：借钱买现货，到期还本息' },
    NO_DISC_K: { zh: '平价公式未折现执行价', wrong: '直接用 K 而不是 PV(K)', fix: 'c + PV(K) = p + S0', alt: '记忆：fiduciary call = protective put' },
    PCP_SIGN: { zh: '平价公式移项符号错误', wrong: '移项时 S0 或 PV(K) 符号弄反', fix: 'p = c − S0 + PV(K)', alt: '先写 c + PV(K) = p + S0 再移项' },
    MRP_RAW: { zh: 'CAPM 未减无风险利率', wrong: 'β 乘以市场回报而不是市场风险溢价', fix: 'E(R) = rf + β×[E(Rm) − rf]', alt: '先算 MRP 再乘 β' },
    NO_RF: { zh: '夏普比率未扣无风险利率', wrong: '分子用了总回报', fix: 'Sharpe = (Rp − rf)/σp', alt: '' },
    TREYNOR: { zh: '夏普 vs 特雷诺混淆', wrong: '分母用了 β', fix: 'Sharpe 用总风险 σ；Treynor 用系统风险 β', alt: '' },
    INDEP_FEES: { zh: '激励费基数错误', wrong: '激励费按扣管理费前的总收益计算', fix: '激励费基数 = 期末价值 − 期初 − 管理费（题设 net of mgmt fee）', alt: '按顺序：先管理费，再激励费' },
    FEE_APPROX: { zh: '费用用近似法', wrong: '用 收益×80% − 2% 近似', fix: '按金额逐项计算后再求净回报率', alt: '' },
    CONCEPT: { zh: '概念理解偏差', wrong: '对考点定义或适用条件理解不准确', fix: '回到 Study Hub 对应小节复习定义与例题', alt: '用“定义→条件→结论”三步复述' },
  };

  // ---------------------------------------------------------------- Generators
  // Each returns {stem, ans, fmt, traps:[[code,value],...], sol, keys, timeline?}
  const G = {
    fvLump() { const P = RI(5, 50) * 1000, r = RI(3, 9) / 100, n = RI(4, 12);
      return { lvl: 1, stem: `An investor deposits ${money(P)} into an account that earns ${pct(r)} per year, compounded annually. The value of the investment ${n} years from today is closest to:`,
        ans: P * (1 + r) ** n, fmt: 'money', traps: [['SIMPLE', P * (1 + r * n)], ['N_OFF', P * (1 + r) ** (n - 1)]],
        sol: `FV = ${P} × ${(1 + r).toFixed(2)}^${n}. BA II Plus: N=${n}, I/Y=${r * 100}, PV=−${P}, PMT=0, CPT FV.`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(-P, 'PV'), '0', 'PMT', 'CPT', 'FV'] }; },
    pvLump() { const F = RI(20, 90) * 1000, r = RI(3, 9) / 100, n = RI(5, 15);
      return { lvl: 1, stem: `An investor will receive ${money(F)} ${n} years from today. If the annual discount rate is ${pct(r)}, the present value of this payment is closest to:`,
        ans: F / (1 + r) ** n, fmt: 'money', traps: [['N_OFF', F / (1 + r) ** (n - 1)], ['SIMPLE', F / (1 + r * n)]],
        sol: `PV = ${F} / ${(1 + r).toFixed(2)}^${n}. N=${n}, I/Y=${r * 100}, FV=${F}, PMT=0, CPT PV (取绝对值).`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(F, 'FV'), '0', 'PMT', 'CPT', 'PV'] }; },
    solveN() { const k = pick([2, 3]), r = RI(4, 10) / 100; const ans = Math.log(k) / Math.log(1 + r);
      return { lvl: 2, stem: `An investment earns an effective annual return of ${pct(r)}. Assuming fractional years are permitted, the time required for the investment to ${k === 2 ? 'double' : 'triple'} in value is closest to:`,
        ans, fmt: 'yrs', traps: [['INT_N', Math.ceil(ans) === rnd(ans, 2) ? Math.ceil(ans) + 1 : Math.ceil(ans)], ['SIMPLE', (k - 1) / r]],
        sol: `N = ln(${k}) / ln(${1 + r}). I/Y=${r * 100}, PV=−100, FV=${k * 100}, PMT=0, CPT N.`,
        keys: [...CLR, ...kv(r * 100, 'IY'), ...kv(-100, 'PV'), ...kv(k * 100, 'FV'), '0', 'PMT', 'CPT', 'N'] }; },
    solveIY() { const P = RI(10, 40) * 1000, m = R(1.3, 2.6), n = RI(5, 14), F = Math.round(P * m / 1000) * 1000;
      return { lvl: 2, stem: `An investment of ${money(P)} grows to ${money(F)} over ${n} years with no intermediate cash flows. The effective annual rate of return is closest to:`,
        ans: (F / P) ** (1 / n) - 1, fmt: 'pct', traps: [['SIMPLE', (F / P - 1) / n], ['N_OFF', (F / P) ** (1 / (n - 1)) - 1]],
        sol: `r = (${F}/${P})^(1/${n}) − 1. N=${n}, PV=−${P}, FV=${F}, PMT=0, CPT I/Y.`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(-P, 'PV'), ...kv(F, 'FV'), '0', 'PMT', 'CPT', 'IY'] }; },
    fvOrd() { const A = RI(2, 9) * 1000, r = RI(3, 8) / 100, n = RI(8, 20);
      return { lvl: 3, stem: `An investor deposits ${money(A)} at the end of each year for ${n} years into an account earning ${pct(r)} annually. The account balance immediately after the final deposit is closest to:`,
        ans: A * aFV(n, r), fmt: 'money', traps: [['END_BGN', A * aFV(n, r) * (1 + r)], ['N_OFF', A * aFV(n - 1, r)]],
        sol: `END mode: N=${n}, I/Y=${r * 100}, PV=0, PMT=−${A}, CPT FV.`, timeline: { type: 'ann', n, start: 1 },
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), '0', 'PV', ...kv(-A, 'PMT'), 'CPT', 'FV'] }; },
    fvDue() { const A = RI(2, 9) * 1000, r = RI(3, 8) / 100, n = RI(8, 20);
      return { lvl: 4, stem: `An investor makes ${n} annual deposits of ${money(A)}, with the first deposit occurring today. If the account earns ${pct(r)} annually, the balance ${n} years from today is closest to:`,
        ans: A * aFV(n, r) * (1 + r), fmt: 'money', traps: [['END_BGN', A * aFV(n, r)], ['N_OFF', A * aFV(n + 1, r)]],
        sol: `BGN mode: N=${n}, I/Y=${r * 100}, PV=0, PMT=−${A}, CPT FV. (= END 结果 × ${1 + r})`, timeline: { type: 'ann', n, start: 0 },
        keys: [...CLR, ...BGN, ...kv(n, 'N'), ...kv(r * 100, 'IY'), '0', 'PV', ...kv(-A, 'PMT'), 'CPT', 'FV'] }; },
    loanPMT() { const L = RI(5, 40) * 10000, r = RI(4, 9) / 100, n = RI(10, 30);
      return { lvl: 4, stem: `An individual borrows ${money(L)} at an annual interest rate of ${pct(r)}. The loan is repaid through ${n} equal annual payments, beginning one year from today. The required annual payment is closest to:`,
        ans: L / aPV(n, r), fmt: 'money', traps: [['END_BGN', L / (aPV(n, r) * (1 + r))], ['SIMPLE', L * (1 + r * n) / n]],
        sol: `END mode: N=${n}, I/Y=${r * 100}, PV=${L}, FV=0, CPT PMT.`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(L, 'PV'), '0', 'FV', 'CPT', 'PMT'] }; },
    deferred() { const A = RI(5, 25) * 1000, r = RI(4, 9) / 100, n = RI(4, 10), k = RI(3, 10); const base = A * aPV(n, r);
      return { lvl: 6, stem: `An annuity makes ${n} annual payments of ${money(A)} each, with the first payment occurring ${k} years from today. If the discount rate is ${pct(r)} annually, the present value of the annuity is closest to:`,
        ans: base / (1 + r) ** (k - 1), fmt: 'money', traps: [['DEFER_N', base / (1 + r) ** k], ['DEFER_BGN_N', base * (1 + r) / (1 + r) ** (k - 1)]],
        sol: `END: N=${n}, I/Y=${r * 100}, PMT=${A}, FV=0 → CPT PV = ${money(base)} (位于 t=${k - 1})；再 N=${k - 1}, FV=${rnd(base, 2)}, PMT=0 → CPT PV。\nBGN 等价法：PV 位于 t=${k}，再折现 N=${k}。`,
        timeline: { type: 'defer', n, k },
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(A, 'PMT'), '0', 'FV', 'CPT', 'PV', ...CLR, ...kv(k - 1, 'N'), ...kv(r * 100, 'IY'), ...kv(rnd(base, 2), 'FV'), 'CPT', 'PV'],
        altKeys: [...CLR, ...BGN, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(A, 'PMT'), '0', 'FV', 'CPT', 'PV', ...CLR, ...kv(k, 'N'), ...kv(rnd(base * (1 + r), 2), 'FV'), 'CPT', 'PV'] }; },
    retire() { const W = RI(2, 8) * 10000, r = RI(4, 8) / 100, n = RI(10, 25), T = RI(10, 30); const atT = W * aPV(n, r) * (1 + r);
      return { lvl: 7, stem: `An investor plans to retire ${T} years from today and wants to withdraw ${money(W)} annually for ${n} years, with the first withdrawal occurring on the retirement date. If the annual discount rate is ${pct(r)}, the lump sum that must be invested today is closest to:`,
        ans: atT / (1 + r) ** T, fmt: 'money', traps: [['END_BGN', W * aPV(n, r) / (1 + r) ** T], ['DEFER_BGN_N', atT / (1 + r) ** (T - 1)]],
        sol: `BGN: N=${n}, I/Y=${r * 100}, PMT=${W}, FV=0 → CPT PV = ${money(atT)} (t=${T})；再 N=${T}, FV=${rnd(atT, 2)}, PMT=0 → CPT PV。`, timeline: { type: 'defer', n, k: T },
        keys: [...CLR, ...BGN, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(W, 'PMT'), '0', 'FV', 'CPT', 'PV'] }; },
    dueToTarget() { const F = RI(20, 60) * 10000, r = RI(3, 7) / 100, n = RI(6, 10), T = n + RI(3, 7); const fvn = F / (1 + r) ** (T - n);
      return { lvl: 8, stem: `An investment requires ${n} equal annual payments, starting today, and will pay out a lump sum of ${money(F)} ${T} years from today. If the annual interest rate is ${pct(r)}, the required annual payment is closest to:`,
        ans: fvn / (aFV(n, r) * (1 + r)), fmt: 'money', traps: [['END_BGN', fvn / aFV(n, r)], ['STAGE_SKIP', F / (aFV(n, r) * (1 + r))]],
        sol: `Step1: N=${T - n}, I/Y=${r * 100}, FV=${F} → CPT PV = ${money(fvn)} (t=${n})。Step2 BGN: N=${n}, FV=${rnd(fvn, 2)}, PV=0 → CPT PMT。`,
        keys: [...CLR, ...kv(T - n, 'N'), ...kv(r * 100, 'IY'), ...kv(F, 'FV'), 'CPT', 'PV', ...CLR, ...BGN, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(rnd(fvn, 2), 'FV'), 'CPT', 'PMT'] }; },
    combo() { const P = RI(10, 40) * 1000, A = RI(2, 8) * 1000, r = RI(4, 8) / 100, n = RI(8, 15);
      return { lvl: 7, stem: `An investor deposits ${money(P)} today and an additional ${money(A)} at the end of each year for ${n} years. If the account earns ${pct(r)} annually, the account balance immediately after the final deposit is closest to:`,
        ans: P * (1 + r) ** n + A * aFV(n, r), fmt: 'money', traps: [['END_BGN', P * (1 + r) ** n + A * aFV(n, r) * (1 + r)], ['MISS_PV', A * aFV(n, r)]],
        sol: `END: N=${n}, I/Y=${r * 100}, PV=−${P}, PMT=−${A}, CPT FV.`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(-P, 'PV'), ...kv(-A, 'PMT'), 'CPT', 'FV'] }; },
    loanBal() { const L = RI(5, 30) * 10000, r = RI(4, 8) / 100, n = RI(15, 30), k = RI(3, 10); const p = L / aPV(n, r);
      return { lvl: 8, stem: `An individual borrows ${money(L)} at an annual interest rate of ${pct(r)}, repayable in ${n} equal annual installments beginning one year from today. The outstanding loan balance immediately after the ${k}th payment is closest to:`,
        ans: p * aPV(n - k, r), fmt: 'money', traps: [['LINEAR', L * (n - k) / n], ['N_OFF', p * aPV(n - k + 1, r)]],
        sol: `CPT PMT = ${money(p)}；再 N=${n - k}, FV=0, CPT PV。或 AMORT: P1=1, P2=${k} → BAL。`,
        keys: [...CLR, ...kv(n, 'N'), ...kv(r * 100, 'IY'), ...kv(L, 'PV'), '0', 'FV', 'CPT', 'PMT', ...kv(n - k, 'N'), 'CPT', 'PV'] }; },
    twoRate() { const P = RI(10, 50) * 1000, r1 = RI(3, 6) / 100, r2 = RI(7, 10) / 100, n1 = RI(3, 6), n2 = RI(4, 8);
      return { lvl: 5, stem: `An investor deposits ${money(P)} today. The investment earns ${pct(r1)} annually for the first ${n1} years and ${pct(r2)} annually for the following ${n2} years. Its value ${n1 + n2} years from today is closest to:`,
        ans: P * (1 + r1) ** n1 * (1 + r2) ** n2, fmt: 'money', traps: [['AVG_RATE', P * (1 + (r1 + r2) / 2) ** (n1 + n2)], ['ONE_RATE', P * (1 + r2) ** (n1 + n2)]],
        sol: `FV = ${P} × ${1 + r1}^${n1} × ${1 + r2}^${n2}。分两段 CPT FV。`,
        keys: [...CLR, ...kv(n1, 'N'), ...kv(r1 * 100, 'IY'), ...kv(-P, 'PV'), '0', 'PMT', 'CPT', 'FV'] }; },
    ear() { const rs = RI(4, 12) / 100, m = pick([2, 4, 12, 365]); const nm = { 2: 'semiannually', 4: 'quarterly', 12: 'monthly', 365: 'daily' }[m];
      return { lvl: 2, stem: `A bank quotes a stated annual interest rate of ${pct(rs)}, compounded ${nm}. The effective annual rate is closest to:`,
        ans: (1 + rs / m) ** m - 1, fmt: 'pct', traps: [['NO_COMP', rs], ['CONT', Math.exp(rs) - 1 + (m === 365 ? 0.0004 : 0)]],
        sol: `EAR = (1 + ${rs}/${m})^${m} − 1。ICONV: NOM=${rs * 100}, C/Y=${m}, CPT EFF。`,
        keys: ['2ND', '2', ...kv(rs * 100, 'ENTER'), 'DOWN', 'DOWN', ...kv(m, 'ENTER'), 'UP', 'CPT'] }; },
    sampleSD() { const xs = Array.from({ length: 5 }, () => RI(-8, 18)); const n = xs.length, mu = xs.reduce((a, b) => a + b) / n;
      const ss = xs.reduce((a, x) => a + (x - mu) ** 2, 0); const mad = xs.reduce((a, x) => a + Math.abs(x - mu), 0) / n;
      return { lvl: 3, stem: `A fund's annual returns over the past five years were ${xs.join('%, ')}%. The sample standard deviation of returns is closest to:`,
        ans: Math.sqrt(ss / (n - 1)) / 100, fmt: 'pct', traps: [['POP_SD', Math.sqrt(ss / n) / 100], ['MAD', mad / 100]],
        sol: `x̄ = ${mu.toFixed(2)}%；s = √[Σ(x−x̄)²/(n−1)] = √(${ss.toFixed(2)}/4)。DATA 输入后 STAT 1-V 读 Sx。`,
        keys: ['2ND', '7', '2ND', 'CEC', ...xs.flatMap(x => [...kNum(x), 'ENTER', 'DOWN', 'DOWN']), '2ND', '8'] }; },
    bondPrice() { const c = RI(2, 8) / 100, y = RI(2, 9) / 100 + 0.005, n = RI(3, 15);
      const semi = (c * 50) * aPV(2 * n, y / 2) + 100 / (1 + y / 2) ** (2 * n);
      return { lvl: 4, stem: `A ${n}-year bond with a par value of 100 pays a ${pct(c)} coupon semiannually. If the yield to maturity is ${pct(y)}, the bond's price is closest to:`,
        ans: semi, fmt: 'num', d: 3, traps: [['NO_SEMI', c * 100 * aPV(n, y) + 100 / (1 + y) ** n], ['SEMI_PMT', c * 100 * aPV(2 * n, y / 2) + 100 / (1 + y / 2) ** (2 * n)]],
        sol: `N=${2 * n}, I/Y=${(y * 50).toFixed(2)}, PMT=${c * 50}, FV=100, CPT PV。`,
        keys: [...CLR, ...kv(2 * n, 'N'), ...kv(y * 50, 'IY'), ...kv(c * 50, 'PMT'), ...kv(100, 'FV'), 'CPT', 'PV'] }; },
    duration() { const md = rnd(R(3, 12), 2), cv = rnd(R(20, 150), 1), dy = pick([-1, 1]) * RI(5, 20) * 10, y = RI(3, 7) / 100; const d = dy / 10000;
      return { lvl: 6, stem: `A bond has a modified duration of ${md} and an annual convexity of ${cv}. If its yield ${dy > 0 ? 'increases' : 'decreases'} by ${Math.abs(dy)} basis points, the approximate percentage change in its full price is closest to:`,
        ans: -md * d + 0.5 * cv * d * d, fmt: 'pct', traps: [['NO_CONVEX', -md * d], ['MAC_VS_MOD', -md * (1 + y / 2) * d + 0.5 * cv * d * d]],
        sol: `%ΔP ≈ −${md}×(${d}) + ½×${cv}×(${d})²。`, keys: [] }; },
    inventory() { const p = [RI(10, 20)]; p.push(p[0] + RI(1, 4)); p.push(p[1] + RI(1, 4)); const u = RI(1, 4) * 100, s = Math.round(u * R(1.5, 2.5) / 10) * 10;
      const layers = (order) => { let left = s, c = 0; for (const pr of order) { const t = Math.min(left, u); c += t * pr; left -= t; } return c; };
      const avg = (p[0] + p[1] + p[2]) / 3 * s;
      return { lvl: 3, stem: `A company began the year with ${u} units of inventory at $${p[0]} per unit, then purchased ${u} units at $${p[1]} and later ${u} units at $${p[2]}. It sold ${s} units during the year. Under FIFO, cost of goods sold is closest to:`,
        ans: layers(p), fmt: 'money', traps: [['FIFO_LIFO', layers([...p].reverse())], ['AVG_COST', avg]],
        sol: `FIFO：先用期初 ${u}@${p[0]}，再用 ${p[1]}… 共 ${s} 件。`, keys: [] }; },
    fxCross() { const usdEur = rnd(R(1.02, 1.25), 4), jpyUsd = rnd(R(105, 155), 2);
      return { lvl: 3, stem: `The spot rates are USD/EUR = ${usdEur} (USD per EUR) and JPY/USD = ${jpyUsd} (JPY per USD). The JPY/EUR cross rate is closest to:`,
        ans: usdEur * jpyUsd, fmt: 'num', d: 2, traps: [['CROSS_INV', jpyUsd / usdEur]],
        sol: `JPY/EUR = (JPY/USD) × (USD/EUR) = ${jpyUsd} × ${usdEur}；USD 约掉。`, keys: [] }; },
    fxFwd() { const S = rnd(R(1.05, 1.4), 4), ip = RI(1, 6) / 100, ib = RI(1, 6) / 100 + 0.005, T = pick([0.5, 1]);
      return { lvl: 5, stem: `The spot USD/GBP rate is ${S} (USD per GBP). The ${T === 1 ? '1-year' : '6-month'} USD interest rate is ${pct(ip)} and the GBP rate is ${pct(ib)} (annualized, actual/360 approximated as ${T} year). The forward USD/GBP rate is closest to:`,
        ans: S * (1 + ip * T) / (1 + ib * T), fmt: 'num', d: 4, traps: [['FWD_INV', S * (1 + ib * T) / (1 + ip * T)]],
        sol: `F = S × (1+i_USD×T)/(1+i_GBP×T)。USD 是报价(price)货币 → 分子。`, keys: [] }; },
    npv() { const r = RI(6, 12) / 100, c0 = RI(8, 20) * 1000, cfs = [RI(3, 8), RI(3, 9), RI(4, 10)].map(x => x * 1000);
      const pv = cfs.reduce((a, c, i) => a + c / (1 + r) ** (i + 1), 0);
      return { lvl: 4, stem: `A project requires an initial investment of ${money(c0)} and is expected to generate cash flows of ${cfs.map(money).join(', ')} at the end of years 1–3. If the required return is ${pct(r)}, the project's NPV is closest to:`,
        ans: pv - c0, fmt: 'money', signed: true, traps: [['N_SHIFT', pv / (1 + r) - c0], ['MISS_CF0', pv]],
        sol: `CF0=−${c0}, C01=${cfs[0]}, C02=${cfs[1]}, C03=${cfs[2]}; NPV I=${r * 100}, CPT。`,
        keys: ['CF', '2ND', 'CEC', ...kv(-c0, 'ENTER'), 'DOWN', ...cfs.flatMap(c => [...kNum(c), 'ENTER', 'DOWN', 'DOWN']), 'NPV', ...kv(r * 100, 'ENTER'), 'DOWN', 'CPT'] }; },
    wacc() { const we = RI(40, 80) / 100, ke = RI(9, 15) / 100, kd = RI(4, 8) / 100, t = RI(20, 35) / 100;
      return { lvl: 3, stem: `A company's target capital structure is ${Math.round(we * 100)}% equity and ${Math.round((1 - we) * 100)}% debt. Its cost of equity is ${pct(ke)}, pre-tax cost of debt is ${pct(kd)}, and marginal tax rate is ${pct(t)}. Its WACC is closest to:`,
        ans: we * ke + (1 - we) * kd * (1 - t), fmt: 'pct', traps: [['PRETAX_KD', we * ke + (1 - we) * kd], ['EQ_WEIGHT', 0.5 * ke + 0.5 * kd * (1 - t)]],
        sol: `WACC = ${we}×${ke} + ${(1 - we).toFixed(2)}×${kd}×(1−${t})。`, keys: [] }; },
    ggm() { const D0 = rnd(R(1, 5), 2), g = RI(2, 6) / 100, r = g + RI(3, 7) / 100;
      return { lvl: 3, stem: `A company just paid a dividend of $${D0.toFixed(2)}. Dividends are expected to grow at ${pct(g)} indefinitely, and the required return is ${pct(r)}. The intrinsic value per share is closest to:`,
        ans: D0 * (1 + g) / (r - g), fmt: 'money', traps: [['D0_D1', D0 / (r - g)], ['GGM_SIGN', D0 * (1 + g) / (r + g)]],
        sol: `V0 = D0(1+g)/(r−g) = ${D0}×${1 + g}/(${r.toFixed(2)}−${g})。`, keys: [] }; },
    forward() { const S = RI(40, 120), r = RI(2, 6) / 100, T = pick([0.5, 1, 2]), D = rnd(R(0.5, 3), 2), td = T / 2;
      const pvd = D / (1 + r) ** td;
      return { lvl: 5, stem: `A stock trades at $${S}. It will pay a dividend of $${D} in ${td} year(s). The annual risk-free rate is ${pct(r)} (annual compounding). The no-arbitrage price of a ${T}-year forward contract on the stock is closest to:`,
        ans: (S - pvd) * (1 + r) ** T, fmt: 'money', traps: [['MISS_DIV', S * (1 + r) ** T], ['FWD_DISC', (S - pvd) / (1 + r) ** T]],
        sol: `F0 = (S0 − PV(D))×(1+r)^T；PV(D) = ${D}/${1 + r}^${td}。`, keys: [] }; },
    pcp() { const S = RI(40, 100), K = S + pick([-10, -5, 0, 5, 10]), r = RI(2, 6) / 100, T = pick([0.5, 1]), c = rnd(R(3, 12), 2);
      const pvk = K / (1 + r) ** T;
      return { lvl: 5, stem: `A European call option with exercise price $${K} and ${T} year(s) to expiration trades at $${c}. The underlying stock is $${S} and the annual risk-free rate is ${pct(r)}. Using put–call parity, the price of the European put with the same terms is closest to:`,
        ans: c - S + pvk, fmt: 'money', traps: [['NO_DISC_K', c - S + K], ['PCP_SIGN', c + S - pvk]],
        sol: `p = c − S0 + K/(1+r)^T = ${c} − ${S} + ${pvk.toFixed(2)}。`, keys: [] }; },
    capm() { const rf = RI(1, 5) / 100, rm = rf + RI(4, 8) / 100, b = rnd(R(0.6, 1.8), 2);
      return { lvl: 2, stem: `The risk-free rate is ${pct(rf)}, the expected market return is ${pct(rm)}, and a stock's beta is ${b}. Using the CAPM, the stock's expected return is closest to:`,
        ans: rf + b * (rm - rf), fmt: 'pct', traps: [['MRP_RAW', rf + b * rm], ['MRP_RAW', b * rm]],
        sol: `E(R) = ${rf} + ${b}×(${rm.toFixed(2)} − ${rf})。`, keys: [] }; },
    sharpe() { const rf = RI(1, 4) / 100, rp = rf + RI(3, 10) / 100, sd = RI(10, 25) / 100, b = rnd(R(0.7, 1.5), 2);
      return { lvl: 2, stem: `A portfolio has an expected return of ${pct(rp)}, standard deviation of ${pct(sd)}, and beta of ${b}. The risk-free rate is ${pct(rf)}. The portfolio's Sharpe ratio is closest to:`,
        ans: (rp - rf) / sd, fmt: 'num', d: 3, traps: [['NO_RF', rp / sd], ['TREYNOR', (rp - rf) / b]],
        sol: `Sharpe = (${rp.toFixed(2)} − ${rf})/${sd}。`, keys: [] }; },
    hfFees() { const V0 = RI(50, 200), g = RI(10, 30) / 100; const V1 = V0 * (1 + g), mf = 0.02 * V1, inc = 0.2 * (V1 - V0 - mf);
      return { lvl: 5, stem: `A hedge fund with $${V0} million of assets charges a 2% management fee based on year-end assets and a 20% incentive fee calculated net of the management fee. The fund's gross return for the year is ${pct(g)}. The investor's net return is closest to:`,
        ans: (V1 - mf - inc) / V0 - 1, fmt: 'pct', traps: [['INDEP_FEES', (V1 - mf - 0.2 * (V1 - V0)) / V0 - 1], ['FEE_APPROX', g * 0.8 - 0.02 + 0.0015]],
        sol: `期末 ${V1.toFixed(2)}；管理费 ${mf.toFixed(2)}；激励费 20%×(${V1.toFixed(2)}−${V0}−${mf.toFixed(2)}) = ${inc.toFixed(2)}。`, keys: [] }; },
  };

  const TVM_SET = ['fvLump', 'pvLump', 'solveN', 'solveIY', 'fvOrd', 'fvDue', 'loanPMT', 'deferred', 'dueToTarget', 'combo', 'twoRate', 'loanBal', 'retire'];
  const MOD_GENS = {
    mod_quant_1: TVM_SET, mod_quant_3: TVM_SET, mod_quant_6: TVM_SET, mod_quant_5: ['ear', 'solveIY', 'twoRate', 'fvLump'], mod_quant_7: ['sampleSD'],
    mod_fi_6: ['bondPrice'], mod_fi_7: ['bondPrice'], mod_fi_8: ['bondPrice', 'ear'], mod_fi_10: ['duration', 'bondPrice'], mod_fi_11: ['duration'], mod_fi_12: ['duration'],
    mod_fsa_7: ['inventory'], mod_econ_7: ['fxCross', 'fxFwd'], mod_econ_8: ['fxCross', 'fxFwd'], mod_corp_2: ['npv'], mod_corp_3: ['wacc'],
    mod_equity_5: ['ggm'], mod_deriv_4: ['forward'], mod_deriv_5: ['forward'], mod_deriv_6: ['forward'], mod_deriv_8: ['pcp'], mod_deriv_9: ['pcp'],
    mod_pm_1: ['sharpe', 'capm'], mod_pm_2: ['capm', 'sharpe'], mod_alt_2: ['hfFees'], mod_alt_3: ['hfFees'],
  };
  const SUBJ_GENS = { quant: TVM_SET, econ: ['fxCross', 'fxFwd'], fsa: ['inventory'], corp: ['npv', 'wacc'], equity: ['ggm'], fi: ['bondPrice', 'duration'], deriv: ['forward', 'pcp'], pm: ['capm', 'sharpe'], alt: ['hfFees'], ethics: [] };

  // ---------------------------------------------------------------- Cheatsheets
  const CHEAT = {
    quant: { rows: [['N', '期数 Number of periods'], ['I/Y', '每期利率 Interest rate'], ['PV', '现值 Present value'], ['PMT', '每期支付 Payment'], ['FV', '终值 Future value'], ['2ND→PMT', 'END/BGN 切换'], ['2ND→2', 'ICONV 名义↔有效利率']],
      pits: ['P/Y = C/Y = 1；每题前 2ND→FV (CLR TVM)，但 CLR TVM 不会重置 BGN', '现金流方向：投入为负，收到为正', '递延年金：END 折 k−1 期，BGN 折 k 期', '允许 fractional years 时不要取整 N'] },
    fi: { rows: [['Price', 'PV of coupons + par'], ['N / I/Y / PMT', '半年付息：×2 / ÷2 / ÷2'], ['ModDur', 'MacDur/(1+y/m)'], ['%ΔP', '−ModDur·Δy + ½·Cvx·Δy²']], pits: ['半年付息三项都要调整', '凸性项恒为正', 'Full price = flat + accrued interest'] },
    fsa: { rows: [['FIFO', 'COGS 用最早成本'], ['LIFO', 'COGS 用最新成本 (US GAAP only)'], ['Diluted EPS', 'if-converted / treasury stock'], ['DTL', 'tax base < carrying amount (asset)']], pits: ['物价上涨：FIFO COGS 低、利润高、存货高', 'IFRS 禁用 LIFO', '利息支付 IFRS 可放 CFO/CFF'] },
    econ: { rows: [['Cross rate', 'A/B × B/C = A/C'], ['Forward', 'F = S(1+i_P)/(1+i_B)'], ['Forward points', '(F − S) × 10,000']], pits: ['报价 P/B：一单位 B 值多少 P', '高利率货币远期贴水', '先写单位再乘除'] },
    corp: { rows: [['NPV', '−CF0 + ΣCF_t/(1+r)^t'], ['IRR', 'NPV = 0 的折现率'], ['WACC', 'we·ke + wd·kd(1−t)']], pits: ['CF 工作表 CF0 输入负数', '用市值权重', 'kd 税后'] },
    equity: { rows: [['GGM', 'V0 = D1/(r−g)'], ['D1', 'D0 × (1+g)'], ['P/E', 'payout/(r−g)']], pits: ['“just paid” = D0', '需要 r > g', '保证金追缴价 P0(1−IM)/(1−MM)'] },
    deriv: { rows: [['Forward', 'F0 = (S0 − PV(I) + PV(C))(1+r)^T'], ['PCP', 'c + PV(K) = p + S0'], ['Binomial', 'π = (1+r−d)/(u−d)']], pits: ['持有收益降低远期价', 'PCP 中 K 必须折现', '期权价值 = 风险中性期望折现'] },
    pm: { rows: [['CAPM', 'rf + β(E(Rm) − rf)'], ['Sharpe', '(Rp − rf)/σp'], ['Treynor', '(Rp − rf)/βp'], ['σ²p', 'w₁²σ₁² + w₂²σ₂² + 2w₁w₂ρσ₁σ₂']], pits: ['Sharpe 用总风险，Treynor 用 β', 'MRP = E(Rm) − rf', 'ρ < 1 才有分散化收益'] },
    alt: { rows: [['Mgmt fee', '% × AUM (期末/期初看题)'], ['Incentive', '% × 超额收益 (net/gross 看题)'], ['Hurdle', 'hard / soft'], ['HWM', '高水位线']], pits: ['费用计算顺序', '激励费基数是否扣管理费', 'Cap rate = NOI / Value'] },
    ethics: { rows: [['I', 'Professionalism'], ['II', 'Integrity of Capital Markets'], ['III', 'Duties to Clients'], ['IV', 'Duties to Employers'], ['V', 'Investment Analysis'], ['VI', 'Conflicts of Interest'], ['VII', 'Responsibilities as CFA Member']], pits: ['法律与 Code 冲突取更严格者', 'MNPI 不得交易', '优先级：客户 > 雇主 > 个人'] },
  };

  // ---------------------------------------------------------------- Build questions
  let seq = 0;
  function build(tpl) {
    const g = G[tpl]();
    const f = v => g.fmt === 'num' ? num(v, g.d ?? 4) : (g.signed && v < 0 ? '−' + fmts[g.fmt](v) : fmts[g.fmt](v));
    const opts = [{ v: g.ans, trap: null }];
    for (const [code, v] of g.traps) {
      if (opts.length >= 3) break;
      if (!isFinite(v) || opts.some(o => f(o.v) === f(v) || Math.abs(o.v - v) < Math.abs(g.ans) * 0.004)) continue;
      opts.push({ v, trap: code });
    }
    let bump = 1.07;
    while (opts.length < 3) { const v = g.ans * bump; if (!opts.some(o => f(o.v) === f(v))) opts.push({ v, trap: 'CONCEPT' }); bump += 0.05; }
    opts.sort(() => Math.random() - 0.5);
    const L = ['A', 'B', 'C'], options = {}, trapMap = {};
    opts.forEach((o, i) => { options[L[i]] = f(o.v); if (o.trap) trapMap[L[i]] = o.trap; });
    const answer = L[opts.findIndex(o => !o.trap)];
    return { id: `gen_${tpl}_${Date.now().toString(36)}_${seq++}`, gen: true, tpl, lvl: g.lvl || 3, stem: g.stem, options, answer, trapMap, sol: g.sol, keys: g.keys || [], altKeys: g.altKeys, timeline: g.timeline, values: Object.fromEntries(opts.map((o, i) => [L[i], o.v])) };
  }
  const gensFor = (mids = [], subj) => { const s = new Set(); mids.forEach(m => (MOD_GENS[m] || []).forEach(x => s.add(x))); if (!s.size) (SUBJ_GENS[subj] || []).forEach(x => s.add(x)); return [...s]; };
  const tplsForTraps = traps => Object.keys(G).filter(t => { try { const g = G[t](); return g.traps.some(([c]) => traps.includes(c)); } catch (_) { return false; } });

  /** Progressive set: n questions sorted by difficulty. focusTraps -> remediation templates. */
  function generateSet({ moduleIds = [], subjectCode = 'quant', n = 10, focusTraps = null }) {
    let tpls = focusTraps && focusTraps.length ? tplsForTraps(focusTraps) : gensFor(moduleIds, subjectCode);
    if (!tpls.length) return [];
    const out = []; for (let i = 0; i < n; i++) out.push(build(tpls[i % tpls.length]));
    return out.sort((a, b) => a.lvl - b.lvl);
  }

  /** Reverse-diagnose a single attempt. */
  function diagnoseAttempt(q, choice) {
    if (choice === q.answer) return null;
    const code = (q.trapMap && q.trapMap[choice]) || 'CONCEPT';
    const t = TRAPS[code] || TRAPS.CONCEPT;
    let delta = '';
    if (q.values && q.values[choice] != null) {
      const ratio = q.values[choice] / q.values[q.answer];
      delta = `你的答案 / 正确答案 = ${ratio.toFixed(4)}`;
    }
    return { code, ...t, delta, yours: q.options?.[choice], correct: q.options?.[q.answer] };
  }

  /** Group wrong attempts by trap code. attempts: [{q, choice}] */
  function diagnoseBatchPatterns(attempts) {
    const groups = {};
    for (const a of attempts) { const d = diagnoseAttempt(a.q, a.choice); if (!d) continue; (groups[d.code] = groups[d.code] || { code: d.code, info: TRAPS[d.code] || TRAPS.CONCEPT, items: [] }).items.push({ ...a, d }); }
    return Object.values(groups).sort((x, y) => y.items.length - x.items.length);
  }

  global.DiagEngine = { TRAPS, CHEAT, G, MOD_GENS, SUBJ_GENS, generateSet, build, diagnoseAttempt, diagnoseBatchPatterns, gensFor, aPV, aFV };
})(typeof window !== 'undefined' ? window : globalThis);
