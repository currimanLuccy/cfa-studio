/* CFA Studio — Mistake Ledger, GitHub/Google Drive cloud cache & tiered AI reverse-diagnosis.
 * All credentials live ONLY in this browser's localStorage. */
(function (global) {
  'use strict';
  const LK = 'cfa_mistake_ledger_v1', CK = 'cfa_ai_cloud_cfg_v1', FILE = 'cfa_studio_mistake_ledger.json';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const empty = () => ({ v: 1, updated: 0, byQuestion: {}, byTrap: {}, byModule: {} });
  let L = load(LK, empty());
  let cfg = load(CK, {});
  const saveCfg = c => { cfg = { ...cfg, ...c }; localStorage.setItem(CK, JSON.stringify(cfg)); };

  // ---------------------------------------------------------------- Ledger
  let syncTimer = null;
  function persist() { L.updated = Date.now(); localStorage.setItem(LK, JSON.stringify(L)); clearTimeout(syncTimer); syncTimer = setTimeout(() => syncAll(true), 4000); }

  /** Record an attempt. Returns { tier, rec } — tier 0 correct, 1 first slip, 2 chronic. */
  function record({ qid, moduleId, correct, choice, trapCode, stem, tpl }) {
    const r = L.byQuestion[qid] = L.byQuestion[qid] || { wrongCount: 0, attempts: 0, wrongHistory: [], moduleId, tpl, stem: (stem || '').slice(0, 220) };
    r.attempts++;
    if (correct) { r.lastCorrect = Date.now(); if (r.wrongCount && !r.mastered && r.wrongHistory.length && Date.now() - r.wrongHistory.at(-1).ts > 0) r.streak = (r.streak || 0) + 1; if (r.streak >= 2) r.mastered = true; persist(); return { tier: 0, rec: r }; }
    r.wrongCount++; r.streak = 0; r.mastered = false;
    r.wrongHistory.push({ choice, trapCode, ts: Date.now() }); if (r.wrongHistory.length > 20) r.wrongHistory.shift();
    const code = trapCode || 'CONCEPT';
    L.byTrap[code] = (L.byTrap[code] || 0) + 1;
    if (moduleId) L.byModule[moduleId] = (L.byModule[moduleId] || 0) + 1;
    persist();
    // generated questions are fresh each time → chronic = same template or same trap repeated
    const tplCount = tpl ? Object.values(L.byQuestion).filter(x => x.tpl === tpl).reduce((a, x) => a + x.wrongCount, 0) : 0;
    const tier = (r.wrongCount >= 2 || L.byTrap[code] >= 2 || tplCount >= 2) ? 2 : 1;
    return { tier, rec: r, trapCount: L.byTrap[code] };
  }
  const chronic = () => Object.entries(L.byQuestion).filter(([, r]) => r.wrongCount >= 2 && !r.mastered).map(([id, r]) => ({ id, ...r }));
  const topTraps = (n = 5) => Object.entries(L.byTrap).sort((a, b) => b[1] - a[1]).slice(0, n);

  function merge(remote) {
    if (!remote || !remote.byQuestion) return;
    for (const [id, rr] of Object.entries(remote.byQuestion)) {
      const lr = L.byQuestion[id];
      if (!lr) { L.byQuestion[id] = rr; continue; }
      if (rr.wrongCount > lr.wrongCount) lr.mastered = !!rr.mastered;
      lr.wrongCount = Math.max(lr.wrongCount, rr.wrongCount); lr.attempts = Math.max(lr.attempts, rr.attempts);
      const seen = new Set(lr.wrongHistory.map(h => h.ts));
      lr.wrongHistory = [...lr.wrongHistory, ...rr.wrongHistory.filter(h => !seen.has(h.ts))].sort((a, b) => a.ts - b.ts).slice(-20);
    }
    for (const k of ['byTrap', 'byModule']) for (const [id, c] of Object.entries(remote[k] || {})) L[k][id] = Math.max(L[k][id] || 0, c);
    L.updated = Date.now(); localStorage.setItem(LK, JSON.stringify(L));
  }

  // ---------------------------------------------------------------- GitHub Gist
  async function gh(path, opt = {}) {
    const res = await fetch('https://api.github.com' + path, { ...opt, headers: { Authorization: 'Bearer ' + cfg.ghToken, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
    if (!res.ok) throw new Error('GitHub ' + res.status);
    return res.json();
  }
  async function syncGitHub() {
    if (!cfg.ghToken) return 'skip';
    if (cfg.gistId) {
      const g = await gh('/gists/' + cfg.gistId);
      const f = g.files[FILE]; if (f) merge(JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content));
      await gh('/gists/' + cfg.gistId, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(L) } } }) });
    } else {
      const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'CFA Studio mistake ledger', public: false, files: { [FILE]: { content: JSON.stringify(L) } } }) });
      saveCfg({ gistId: g.id });
    }
    return 'ok';
  }

  // ---------------------------------------------------------------- Google Drive (GIS token client, drive.file scope)
  let gTok = null, gExp = 0;
  function loadGis() { return new Promise((ok, no) => { if (global.google?.accounts?.oauth2) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  async function driveToken(interactive) {
    if (gTok && Date.now() < gExp) return gTok;
    if (!interactive || !cfg.gClientId) return null;
    await loadGis();
    return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({ client_id: cfg.gClientId, scope: 'https://www.googleapis.com/auth/drive.file', callback: r => { if (r.error) return no(new Error(r.error)); gTok = r.access_token; gExp = Date.now() + (r.expires_in - 60) * 1000; ok(gTok); } }).requestAccessToken());
  }
  async function syncDrive(interactive) {
    const t = await driveToken(interactive); if (!t) return 'skip';
    const H = { Authorization: 'Bearer ' + t };
    let id = cfg.gFileId;
    if (!id) { const q = encodeURIComponent(`name='${FILE}' and trashed=false`); const r = await (await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`, { headers: H })).json(); id = r.files?.[0]?.id; }
    if (id) { const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: H }); if (r.ok) merge(await r.json()); else id = null; }
    const meta = { name: FILE, mimeType: 'application/json', ...(id ? {} : cfg.gFolderId ? { parents: [cfg.gFolderId] } : {}) };
    const fd = new FormData(); fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' })); fd.append('file', new Blob([JSON.stringify(L)], { type: 'application/json' }));
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files${id ? '/' + id : ''}?uploadType=multipart`, { method: id ? 'PATCH' : 'POST', headers: H, body: fd });
    if (!res.ok) throw new Error('Drive ' + res.status);
    const j = await res.json(); saveCfg({ gFileId: j.id }); return 'ok';
  }

  let lastSync = { gh: '—', drive: '—' };
  async function syncAll(silent) {
    const out = {};
    try { out.gh = await syncGitHub(); } catch (e) { out.gh = '✗ ' + e.message; }
    try { out.drive = await syncDrive(!silent); } catch (e) { out.drive = '✗ ' + e.message; }
    lastSync = { ...out, at: new Date().toLocaleTimeString() };
    global.dispatchEvent?.(new CustomEvent('ledger-synced', { detail: lastSync }));
    return lastSync;
  }
  function exportJson() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(L, null, 1)], { type: 'application/json' })); a.download = FILE; a.click(); }
  async function importJson(file) { merge(JSON.parse(await file.text())); }

  // ---------------------------------------------------------------- AI reasoning API
  const PRESETS = {
    'claude-opus': { kind: 'anthropic', model: 'claude-opus-4-6', label: 'Claude Opus' },
    'claude-sonnet': { kind: 'anthropic', model: 'claude-sonnet-4-6', label: 'Claude Sonnet' },
    'openai-o3': { kind: 'openai', base: 'https://api.openai.com/v1', model: 'o3', label: 'OpenAI o3' },
    'openai-41': { kind: 'openai', base: 'https://api.openai.com/v1', model: 'gpt-4.1', label: 'OpenAI GPT-4.1' },
    'deepseek-r1': { kind: 'openai', base: 'https://api.deepseek.com/v1', model: 'deepseek-reasoner', label: 'DeepSeek R1' },
    'gemini': { kind: 'gemini', model: 'gemini-2.5-pro', label: 'Gemini' },
    'custom': { kind: 'openai', base: '', model: '', label: 'Custom (OpenAI-compatible)' },
  };
  const aiReady = () => !!cfg.aiKey;
  async function askAI(prompt) {
    const p = { ...(PRESETS[cfg.aiPreset || 'claude-sonnet']), ...(cfg.aiModel ? { model: cfg.aiModel } : {}), ...(cfg.aiBase ? { base: cfg.aiBase } : {}) };
    const sys = 'You are a CFA Level I tutor. Reply in Simplified Chinese with English CFA terms. Be concise: (1) 错误发生在哪一步 (2) 为什么会这样想 (3) 更符合该考生习惯的方法 (4) 一道同类变式题(英文题干, 不给答案).';
    if (p.kind === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': cfg.aiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' }, body: JSON.stringify({ model: p.model, max_tokens: 900, system: sys, messages: [{ role: 'user', content: prompt }] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status); return j.content.map(c => c.text || '').join('');
    }
    if (p.kind === 'gemini') {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent?key=${encodeURIComponent(cfg.aiKey)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ parts: [{ text: prompt }] }] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status); return j.candidates?.[0]?.content?.parts?.map(x => x.text).join('') || '';
    }
    const r = await fetch(p.base.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + cfg.aiKey, 'content-type': 'application/json' }, body: JSON.stringify({ model: p.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status); return j.choices?.[0]?.message?.content || '';
  }
  /** Tier-2 deep diagnosis: deterministic telemetry + optional LLM. */
  async function deepDiagnose(q, choice, diag, rec) {
    const prompt = `Question: ${q.stem || ''}\nOptions: ${JSON.stringify(q.options)}\nCorrect: ${q.answer}. Student chose: ${choice}.\nWrong count on this item/pattern: ${rec?.wrongCount || 1}; history: ${JSON.stringify((rec?.wrongHistory || []).slice(-5))}\nDeterministic reverse-solver: trap=${diag?.code} (${diag?.zh}); inferred action: ${diag?.wrong}; ${diag?.delta || ''}\nOfficial solution: ${q.sol || ''}\nTop chronic traps for this student: ${JSON.stringify(topTraps(3))}`;
    const text = await askAI(prompt);
    if (rec) { rec.lastAiDiagnosis = text.slice(0, 1500); persist(); }
    return text;
  }

  global.CloudAI = { record, chronic, topTraps, merge, syncAll, exportJson, importJson, askAI, deepDiagnose, aiReady, PRESETS, get cfg() { return cfg; }, saveCfg, get ledger() { return L; }, get lastSync() { return lastSync; } };
})(typeof window !== 'undefined' ? window : globalThis);
