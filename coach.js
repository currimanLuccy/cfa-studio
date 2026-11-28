/* CFA Studio — Interactive Diagnostic Coach (5 stages):
 * 1 cheatsheet → 2 progressive drill → 3 grouped error diagnosis → 4 alt method + BA II+ replay → 5 targeted remediation. */
(function (global) {
  'use strict';
  const E = () => global.DiagEngine, C = () => global.CloudAI, A = () => global.CFAApp || {};
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SUBJ = { quant: 'Quantitative Methods', econ: 'Economics', fsa: 'Financial Statement Analysis', corp: 'Corporate Issuers', equity: 'Equity', fi: 'Fixed Income', deriv: 'Derivatives', alt: 'Alternative Investments', pm: 'Portfolio Management', ethics: 'Ethics' };
  let S = null, host = null;

  function ensureHost() {
    if (host) return host;
    host = document.createElement('div'); host.id = 'coach-overlay'; host.className = 'coach-overlay';
    document.body.appendChild(host);
    host.addEventListener('click', onClick);
    return host;
  }
  const close = () => { host?.classList.remove('open'); S = null; };

  function buildSet({ moduleIds, subjectCode, focusTraps, n = 10 }) {
    const gen = E().generateSet({ moduleIds, subjectCode, n: focusTraps ? Math.min(n, 6) : n, focusTraps });
    let stat = [];
    try { stat = (A().getSectionQuestions?.(moduleIds || [], true) || []).filter(q => q.options && q.answer); } catch (_) {}
    // prioritise static questions the learner has missed before
    const led = C().ledger.byQuestion;
    stat.sort((a, b) => ((led[b.id]?.wrongCount || 0) - (led[a.id]?.wrongCount || 0)) || Math.random() - 0.5);
    const nStat = gen.length ? Math.min(3, stat.length) : Math.min(n, stat.length);
    return [...stat.slice(0, nStat), ...gen].slice(0, Math.max(n, nStat));
  }

  function open(opts = {}) {
    const subjectCode = opts.subjectCode || 'quant';
    const moduleIds = opts.moduleIds || [];
    const qs = buildSet({ ...opts, subjectCode, moduleIds });
    S = { ...opts, subjectCode, moduleIds, qs, i: 0, ans: {}, stage: opts.focusTraps ? 2 : 1, ai: {}, round: (opts.round || 1) };
    ensureHost().classList.add('open');
    render();
  }

  // ---------------------------------------------------------------- Rendering
  function render() {
    if (!S) return;
    const title = S.title || (S.moduleIds[0] ? S.moduleIds.join(', ') : SUBJ[S.subjectCode]);
    const body = S.stage === 0 ? pickerHtml() : S.stage === 1 ? cheatHtml() : S.stage === 2 ? drillHtml() : S.stage === 3 ? reportHtml() : settingsHtml();
    host.innerHTML = `<div class="coach-panel" role="dialog" aria-label="Diagnostic Coach">
      <header class="coach-head"><div><b>🎓 Diagnostic Coach</b><span class="coach-sub">${esc(title)}${S.round > 1 ? ` · 追击第 ${S.round} 轮` : ''}</span></div>
      <div class="coach-head-btns"><button class="btn btn-sm" data-c="calc">🧮 BA II+</button><button class="btn btn-sm" data-c="settings">⚙ 云端 & AI</button><button class="btn btn-sm" data-c="close" aria-label="Close">✕</button></div></header>
      <div class="coach-body">${body}</div></div>`;
  }

  function pickerHtml() {
    const mods = A().listModules?.() || [];
    const bySub = {}; mods.forEach(m => (bySub[m.subjectCode] = bySub[m.subjectCode] || []).push(m));
    const chron = C().chronic(), traps = C().topTraps(4);
    return `<h3>选择要练习的小节</h3>
      ${traps.length ? `<div class="coach-note">你最常犯：${traps.map(([c, n]) => `<span class="chip">${esc(E().TRAPS[c]?.zh || c)} ×${n}</span>`).join(' ')} <button class="btn btn-sm btn-primary" data-c="remed-all">🎯 针对高频错因追击</button></div>` : ''}
      ${chron.length ? `<p class="muted">反复错题 ${chron.length} 道（错次 ≥ 2）将在练习中优先出现并自动启动错因反推。</p>` : ''}
      ${Object.entries(bySub).map(([s, ms]) => `<details class="coach-subj"><summary>${esc(SUBJ[s] || s)} <span class="muted">${ms.length} 节</span></summary>
        ${ms.map(m => `<button class="coach-mod" data-c="pick" data-mod="${m.id}" data-subj="${s}"><span>${esc(m.title)}</span><span class="muted">${m.count} Q${E().gensFor([m.id], s).length ? ' + ∞ 变式' : ''}${C().ledger.byModule[m.id] ? ` · 错 ${C().ledger.byModule[m.id]}` : ''}</span></button>`).join('')}</details>`).join('')}`;
  }

  function cheatHtml() {
    const ch = E().CHEAT[S.subjectCode] || E().CHEAT.quant;
    return `<h3>Stage 1 · 考前速查 Cheatsheet</h3>
      <table class="coach-table"><thead><tr><th>Key / 概念</th><th>含义</th></tr></thead><tbody>${ch.rows.map(r => `<tr><td><code>${esc(r[0])}</code></td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>
      <h4>⚠ 易错提醒</h4><ul class="coach-list">${ch.pits.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      <p class="muted">共 ${S.qs.length} 题，难度递增；先独立作答（可用 BA II+），提交后才显示解析。</p>
      <button class="btn btn-primary" data-c="start" ${S.qs.length ? '' : 'disabled'}>开始练习 →</button>`;
  }

  function stemHtml(q) {
    if (q.gen) return `<p class="coach-stem">${esc(q.stem)}</p>`;
    return A().renderQuestionBlocksHtml ? A().renderQuestionBlocksHtml(q.blocks || []) : `<p>${esc((q.blocks || []).map(b => b.content).join(' '))}</p>`;
  }

  function drillHtml() {
    const q = S.qs[S.i], a = S.ans[q.id];
    const led = C().ledger.byQuestion[q.id];
    const opts = Object.entries(q.options).map(([k, v]) => {
      let cls = 'coach-opt'; if (a) { if (k === q.answer) cls += ' ok'; else if (k === a.choice) cls += ' bad'; }
      return `<button class="${cls}" data-c="ans" data-k="${k}" ${a ? 'disabled' : ''}><b>${k}.</b> ${esc(v)}</button>`;
    }).join('');
    let fb = '';
    if (a) {
      const right = a.choice === q.answer;
      fb = `<div class="coach-fb ${right ? 'ok' : 'bad'}"><b>${right ? '✓ Correct' : '✗ Incorrect'} — ${esc(q.options[q.answer])}</b>
        ${q.sol ? `<p>${esc(q.sol).replace(/\n/g, '<br>')}</p>` : q.solutionImg ? `<p><a href="${esc(q.solutionImg)}" target="_blank" rel="noopener">查看官方解析</a></p>` : ''}
        ${!right ? tierHtml(q, a) : ''}
        ${q.keys?.length ? `<button class="btn btn-sm" data-c="replay" data-which="keys">▶ 在 BA II Plus 上逐键演示</button>` : ''}</div>`;
    }
    return `<div class="coach-progress"><span>Question ${S.i + 1} of ${S.qs.length}</span><span>${Object.keys(S.ans).length}/${S.qs.length} 已完成</span></div>
      <div class="coach-bar"><i style="width:${(Object.keys(S.ans).length / S.qs.length) * 100}%"></i></div>
      ${led?.wrongCount ? `<span class="chip warn">历史错次 ${led.wrongCount}</span>` : ''}
      ${stemHtml(q)}<div class="coach-opts">${opts}</div>${fb}
      <div class="coach-nav">${S.i > 0 ? '<button class="btn" data-c="prev">← 上一题</button>' : '<span></span>'}
      ${a ? (S.i < S.qs.length - 1 ? '<button class="btn btn-primary" data-c="next">下一题 →</button>' : '<button class="btn btn-primary" data-c="finish">查看诊断报告 →</button>') : ''}</div>`;
  }

  function tierHtml(q, a) {
    const d = a.diag;
    if (a.tier < 2 && !a.forceDeep) return `<div class="coach-tier1">错次: ${a.rec?.wrongCount || 1}（同类再错将自动启动错因反推）
      <button class="btn btn-sm" data-c="deep">🔬 立即反推错因</button></div>`;
    const ai = S.ai[q.id];
    return `<div class="coach-diag"><h4>🔬 错因反推 · ${esc(d.zh)}</h4>
      <table class="coach-table"><tbody><tr><th>你的答案</th><td>${esc(d.yours)}</td></tr><tr><th>正确答案</th><td>${esc(d.correct)}</td></tr>
      <tr><th>推断你的操作</th><td>${esc(d.wrong)}</td></tr><tr><th>正确做法</th><td>${esc(d.fix)}</td></tr>${d.delta ? `<tr><th>数值线索</th><td>${esc(d.delta)}</td></tr>` : ''}</tbody></table>
      ${d.alt ? `<p>💡 <b>换一种方法：</b>${esc(d.alt)}</p>` : ''}
      ${q.timeline ? timelineSvg(q.timeline) : ''}
      ${q.altKeys ? `<button class="btn btn-sm" data-c="replay" data-which="altKeys">▶ 演示 BGN 等价法</button>` : ''}
      <div class="coach-ai">${ai ? (ai.loading ? '⏳ 高性能推理中…' : `<b>🤖 AI 深度推理</b><div class="coach-ai-text">${esc(ai.text).replace(/\n/g, '<br>')}</div>`) : C().aiReady() ? '' : '<span class="muted">未配置推理 API，已使用本地确定性反推引擎。⚙ 中可接入 Claude Opus / Sonnet。</span>'}</div></div>`;
  }

  function timelineSvg(t) {
    const total = t.type === 'defer' ? t.k + t.n - 1 : t.n, W = 560, pad = 24, step = (W - 2 * pad) / Math.max(total, 1);
    const x = i => pad + i * step;
    let pays = [], marks = '';
    if (t.type === 'defer') { for (let i = t.k; i < t.k + t.n; i++) pays.push(i);
      marks = `<circle cx="${x(t.k - 1)}" cy="34" r="6" class="tl-end"/><text x="${x(t.k - 1)}" y="18" class="tl-lbl">END PV t=${t.k - 1}</text>
        <circle cx="${x(t.k)}" cy="34" r="6" class="tl-bgn"/><text x="${x(t.k)}" y="62" class="tl-lbl">BGN PV t=${t.k}</text>`;
    } else for (let i = t.start; i < t.start + t.n; i++) pays.push(i);
    const ticks = Array.from({ length: total + 1 }, (_, i) => `<line x1="${x(i)}" x2="${x(i)}" y1="40" y2="48" class="tl-tick"/>${total <= 20 || i % 2 === 0 ? `<text x="${x(i)}" y="80" class="tl-num">${i}</text>` : ''}`).join('');
    return `<svg class="coach-tl" viewBox="0 0 ${W} 90" role="img" aria-label="Cash-flow timeline"><line x1="${pad}" x2="${W - pad}" y1="44" y2="44" class="tl-axis"/>${ticks}
      ${pays.map(i => `<rect x="${x(i) - 3}" y="44" width="6" height="22" class="tl-pay"/>`).join('')}${marks}</svg>
      <p class="muted">▮ = 付款；${t.type === 'defer' ? '● 蓝 = END 模式 PV 落点（需再折 k−1 期）；● 绿 = BGN 模式 PV 落点（再折 k 期）' : t.start === 0 ? '首付在 t=0 → BGN' : '首付在 t=1 → END'}</p>`;
  }

  function reportHtml() {
    const atts = S.qs.map(q => ({ q, choice: S.ans[q.id]?.choice })).filter(a => a.choice);
    const right = atts.filter(a => a.choice === a.q.answer).length;
    const groups = E().diagnoseBatchPatterns(atts.filter(a => a.choice !== a.q.answer));
    S.lastTraps = groups.map(g => g.code);
    return `<h3>Final score</h3><div class="coach-score">${right}/${atts.length} · ${Math.round(right / Math.max(atts.length, 1) * 100)}%</div>
      ${groups.length ? `<h3>你的错误出现在哪里？</h3>` + groups.map(g => `<div class="coach-group"><h4>${g.items.length > 1 ? `同一类错误 ×${g.items.length}` : '错因'} · ${esc(g.info.zh)} <span class="muted">(累计 ${C().ledger.byTrap[g.code] || g.items.length} 次)</span></h4>
        <table class="coach-table"><thead><tr><th>题目</th><th>你的答案</th><th>正确答案</th></tr></thead><tbody>
        ${g.items.map(it => `<tr><td>Q${S.qs.indexOf(it.q) + 1}</td><td class="bad">${esc(it.d.yours)}</td><td class="ok">${esc(it.d.correct)}</td></tr>`).join('')}</tbody></table>
        <p><b>推断：</b>${esc(g.info.wrong)}</p><p><b>改正：</b>${esc(g.info.fix)}</p>${g.info.alt ? `<p>💡 <b>建议你换一种更符合思维习惯的方法：</b>${esc(g.info.alt)}</p>` : ''}
        ${g.items.find(it => it.q.timeline) ? timelineSvg(g.items.find(it => it.q.timeline).q.timeline) : ''}</div>`).join('')
        : '<p class="coach-fb ok">全部正确 🎉 可以进入下一节，或挑战更高难度。</p>'}
      <h4>✅ 做完后自查</h4><ul class="coach-list"><li>END / BGN：第一笔现金流在今天还是一年后？</li><li>N：付款次数与期限是否一致，是否需分两阶段？</li><li>正负号：投入为负，收到为正。</li></ul>
      <div class="coach-nav">${groups.length ? '<button class="btn btn-primary" data-c="remed">🎯 针对薄弱点再练一组</button>' : ''}<button class="btn" data-c="again">🔁 同节新一组</button><button class="btn" data-c="picker">📚 换小节</button></div>
      <p class="muted">错题已写入错题账本${C().cfg.ghToken || C().cfg.gClientId ? '，并自动同步到云端' : '（⚙ 中可开启 GitHub / Google Drive 同步）'}。</p>`;
  }

  function settingsHtml() {
    const c = C().cfg, P = C().PRESETS, ls = C().lastSync;
    return `<h3>⚙ 云端错题缓存 & AI 推理 API</h3><p class="muted">所有密钥仅保存在本浏览器 localStorage，不会上传到仓库。</p>
      <fieldset class="coach-fs"><legend>🤖 高性能推理 API（仅反复错误时调用）</legend>
        <label>Provider <select id="cf-preset">${Object.entries(P).map(([k, p]) => `<option value="${k}" ${(c.aiPreset || 'claude-sonnet') === k ? 'selected' : ''}>${p.label}${p.model ? ' · ' + p.model : ''}</option>`).join('')}</select></label>
        <label>API Key <input id="cf-aikey" type="password" value="${esc(c.aiKey || '')}" placeholder="sk-ant-… / sk-…"></label>
        <label>Model override <input id="cf-aimodel" value="${esc(c.aiModel || '')}" placeholder="可留空"></label>
        <label>Base URL (custom) <input id="cf-aibase" value="${esc(c.aiBase || '')}" placeholder="https://…/v1"></label></fieldset>
      <fieldset class="coach-fs"><legend>GitHub Gist</legend>
        <label>Personal Access Token (gist scope) <input id="cf-gh" type="password" value="${esc(c.ghToken || '')}"></label>
        <label>Gist ID <input id="cf-gist" value="${esc(c.gistId || '')}" placeholder="首次同步自动创建"></label></fieldset>
      <fieldset class="coach-fs"><legend>Google Drive</legend>
        <label>OAuth Client ID (Web, 授权来源 currimanluccy.github.io) <input id="cf-gcid" value="${esc(c.gClientId || '')}"></label>
        <label>Folder ID (可选) <input id="cf-gfolder" value="${esc(c.gFolderId || '')}" placeholder="1H5raJnQKhhgKnSB71iguxa__TdMExOdq"></label></fieldset>
      <div class="coach-nav"><button class="btn btn-primary" data-c="savecfg">保存</button><button class="btn" data-c="sync">☁ 立即同步</button><button class="btn" data-c="export">⬇ 导出 JSON</button><label class="btn">⬆ 导入<input type="file" id="cf-import" accept=".json" hidden></label><button class="btn" data-c="back">← 返回</button></div>
      <p class="muted">上次同步：GitHub ${esc(ls.gh)} · Drive ${esc(ls.drive)} ${ls.at ? '· ' + ls.at : ''}｜账本：${Object.keys(C().ledger.byQuestion).length} 题，反复错题 ${C().chronic().length}</p>`;
  }

  // ---------------------------------------------------------------- Events
  function answer(k) {
    const q = S.qs[S.i]; const right = k === q.answer;
    const diag = E().diagnoseAttempt(q, k);
    const { tier, rec } = C().record({ qid: q.id, moduleId: q.moduleId || S.moduleIds[0], correct: right, choice: k, trapCode: diag?.code, stem: q.stem || '', tpl: q.tpl });
    S.ans[q.id] = { choice: k, diag, tier, rec };
    if (!right && tier >= 2) runAI(q);
    render();
  }
  async function runAI(q) {
    const a = S.ans[q.id]; if (!C().aiReady() || S.ai[q.id]) return;
    S.ai[q.id] = { loading: true }; render();
    try { S.ai[q.id] = { text: await C().deepDiagnose({ ...q, stem: q.stem || (q.blocks || []).map(b => b.content || '').join(' ') }, a.choice, a.diag, a.rec) }; }
    catch (e) { S.ai[q.id] = { text: 'AI 调用失败：' + e.message + '（已保留本地反推结果）' }; }
    if (S) render();
  }
  function replay(keys) {
    if (!keys?.length || !global.BAIIPlus) return;
    document.getElementById('desktop-calc-btn')?.click();
    setTimeout(() => global.BAIIPlus.engine.autoReplayKeys(keys, kid => document.querySelectorAll('[data-bakey]').forEach(b => b.classList.toggle('is-replaying', b.getAttribute('data-bakey') === kid))), 350);
  }
  function onClick(e) {
    const b = e.target.closest('[data-c]'); if (!b) { if (e.target === host) close(); return; }
    const c = b.dataset.c, q = S?.qs[S.i];
    if (c === 'close') return close();
    if (c === 'calc') return document.getElementById('desktop-calc-btn')?.click();
    if (c === 'settings') { S.prevStage = S.stage; S.stage = 4; }
    else if (c === 'back') S.stage = S.prevStage ?? 1;
    else if (c === 'start') S.stage = 2;
    else if (c === 'ans') return answer(b.dataset.k);
    else if (c === 'next') S.i++;
    else if (c === 'prev') S.i--;
    else if (c === 'finish') S.stage = 3;
    else if (c === 'deep') { S.ans[q.id].forceDeep = true; runAI(q); }
    else if (c === 'replay') return replay(q[b.dataset.which]);
    else if (c === 'remed') return open({ ...S, focusTraps: S.lastTraps.filter(t => t !== 'CONCEPT').length ? S.lastTraps : null, round: S.round + 1 });
    else if (c === 'remed-all') return open({ subjectCode: 'quant', focusTraps: C().topTraps(4).map(x => x[0]), title: '高频错因追击', round: 2 });
    else if (c === 'again') return open({ moduleIds: S.moduleIds, subjectCode: S.subjectCode, title: S.title });
    else if (c === 'picker') return openPicker();
    else if (c === 'pick') return open({ moduleIds: [b.dataset.mod], subjectCode: b.dataset.subj, title: b.querySelector('span')?.textContent });
    else if (c === 'savecfg' || c === 'sync') {
      const v = id => document.getElementById(id)?.value.trim();
      C().saveCfg({ aiPreset: v('cf-preset'), aiKey: v('cf-aikey'), aiModel: v('cf-aimodel'), aiBase: v('cf-aibase'), ghToken: v('cf-gh'), gistId: v('cf-gist'), gClientId: v('cf-gcid'), gFolderId: v('cf-gfolder') });
      if (c === 'sync') { b.textContent = '同步中…'; C().syncAll(false).then(render); return; }
    }
    else if (c === 'export') return C().exportJson();
    render();
  }
  document.addEventListener('change', e => { if (e.target.id === 'cf-import' && e.target.files[0]) C().importJson(e.target.files[0]).then(render); });

  function openPicker() { S = { stage: 0, qs: [], moduleIds: [], subjectCode: 'quant', ans: {}, ai: {}, round: 1, title: '全部 10 科 · 96 小节' }; ensureHost().classList.add('open'); render(); }

  /** Banner for Mistake Vault: chronic items → deep diagnosis drill. */
  function chronicBannerHtml() {
    const ch = C().chronic(); if (!ch.length && !C().topTraps(1).length) return '';
    const traps = C().topTraps(3);
    return `<div class="coach-banner"><b>🔬 反复错误 ${ch.length} 题</b> ${traps.map(([c, n]) => `<span class="chip">${esc(E().TRAPS[c]?.zh || c)} ×${n}</span>`).join(' ')}
      <button class="btn btn-sm btn-primary" id="coach-chronic-btn">错因反推 & 变式追击</button></div>`;
  }
  function bindChronicBanner() {
    document.addEventListener('click', e => { if (!e.target.closest('#coach-chronic-btn')) return;
      const mods = [...new Set(C().chronic().map(r => r.moduleId).filter(Boolean))];
      const traps = C().topTraps(4).map(x => x[0]).filter(t => t !== 'CONCEPT');
      open({ moduleIds: mods, subjectCode: (mods[0] || 'mod_quant').split('_')[1], focusTraps: traps.length ? traps : null, title: '反复错题追击', round: 2 });
    });
  }

  bindChronicBanner();
  function openSettings() { openPicker(); S.prevStage = 0; S.stage = 4; render(); }
  global.Coach = { open, openPicker, openSettings, close, chronicBannerHtml, timelineSvg };
})(typeof window !== 'undefined' ? window : globalThis);
