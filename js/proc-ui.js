/* ==========================================================================
   2. PROCESS API SIMULATOR UI
   ========================================================================== */
(function initProcSimulator() {
  const { SHELL, lex, parse, gen, q, alive, runnable, init, nextPid, step, slice } = window.ProcEngine;
  const EXS = window.PROC_EXAMPLES;

  const $ = id => document.getElementById('proc-' + id);
  const PAL = ['#93c5fd', '#fca5a5', '#fcd34d', '#86efac', '#c4b5fd', '#fdba74', '#d4d4d8', '#67e8f9', '#f9a8d4', '#bef264', '#a5b4fc', '#f0abfc'];
  const PAL_TEXT_LIGHT = ['#1d4ed8', '#b91c1c', '#b45309', '#15803d', '#6d28d9', '#c2410c', '#3f3f46', '#0e7490', '#be185d', '#4d7c0f', '#4338ca', '#a21caf'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ST = { running: 'Running', ready: 'Ready', blocked: 'Blocked', zombie: 'Zombie', done: 'Terminated' };
  const S = { src: EXS[0].src, ok: false, pol: 'parent', seed: 12345, lbuf: true, xfail: false, hist: [], i: 0, timer: null, editing: false, colour: true };
  let MAIN = [];

  const cfg = () => ({ seed: S.seed, lbuf: S.lbuf, xfail: S.xfail });
  const col = (W, pid) => PAL[Math.max(0, W.order.indexOf(pid)) % PAL.length];
  const colText = (W, pid) => {
    const idx = Math.max(0, W.order.indexOf(pid)) % PAL.length;
    return document.documentElement.getAttribute('data-theme') === 'dark' ? PAL[idx] : PAL_TEXT_LIGHT[idx];
  };
  const clone = W => JSON.parse(JSON.stringify(W));
  const done = W => !runnable(W).length;
  const dot = s => /[.!?]$/.test(s) ? s : s + '.';

  function highlightC(line) {
    if (!line) return ' ';
    if (/^\s*#/.test(line)) return `<span class="syn-pp">${esc(line)}</span>`;
    let out = '', i = 0, n = line.length;
    const KW = new Set(['int','pid_t','char','void','if','else','for','while','do','return','break','continue','NULL']);
    const FN = new Set(['fork','wait','waitpid','exit','_exit','printf','fprintf','puts','perror','fflush','sleep','getpid','getppid','execl','execlp','execv','execvp','WEXITSTATUS','WIFEXITED','main']);
    while (i < n) {
      if (line[i] === '/' && line[i + 1] === '/') { out += `<span class="syn-com">${esc(line.slice(i))}</span>`; break; }
      if (line[i] === '"') {
        let j = i + 1; while (j < n && line[j] !== '"') { if (line[j] === '\\') j++; j++; }
        out += `<span class="syn-str">${esc(line.slice(i, j + 1))}</span>`; i = j + 1; continue;
      }
      if (/\d/.test(line[i]) && (i === 0 || !/\w/.test(line[i - 1]))) {
        let j = i; while (j < n && /[0-9xXa-fA-F]/.test(line[j])) j++;
        out += `<span class="syn-num">${esc(line.slice(i, j))}</span>`; i = j; continue;
      }
      if (/[A-Za-z_]/.test(line[i])) {
        let j = i; while (j < n && /\w/.test(line[j])) j++;
        const w = line.slice(i, j);
        if (KW.has(w)) out += `<span class="syn-kw">${esc(w)}</span>`;
        else if (FN.has(w)) out += `<span class="syn-fn">${esc(w)}</span>`;
        else out += esc(w);
        i = j; continue;
      }
      out += esc(line[i++]);
    }
    return out || ' ';
  }

  function compile() {
    const ce = $('cerr');
    try { MAIN = gen(parse(lex(S.src))); S.ok = true; ce.hidden = true; }
    catch (e) { S.ok = false; ce.hidden = false; ce.textContent = e.message; MAIN = []; }
    stop(); S.hist = [init(MAIN, cfg())]; S.i = 0; $('outs').innerHTML = ''; $('exStat').textContent = ''; render();
  }

  function stepFwd() {
    if (!S.ok) return false;
    if (S.i < S.hist.length - 1) { S.i++; render(); return true; }
    const cur = S.hist[S.i]; if (cur.err) return false;
    const W = clone(cur); const pid = nextPid(W, S.pol);
    if (pid == null || pid === undefined) { render(); return false; }
    return commit(W, pid);
  }

  function commit(W, pid) {
    try { step(W, S.pol, pid, MAIN); } catch (e) { W.err = e.message; W.ev = 'Stopped: ' + e.message; }
    S.hist = S.hist.slice(0, S.i + 1); S.hist.push(W); S.i++; render(); return !W.err;
  }

  function stop() { clearInterval(S.timer); S.timer = null; $('bPlay').textContent = 'Play'; }
  APP.stopProc = stop;

  function play() {
    if (S.timer) return stop();
    if (done(S.hist[S.i]) && S.i === S.hist.length - 1) S.i = 0;
    S.timer = setInterval(() => { if (!stepFwd()) stop(); }, 700 / +$('speed').value);
    $('bPlay').textContent = 'Pause';
  }

  function render() {
    const W = S.hist[S.i];
    const r = runnable(W), fin = done(W);
    const blockedCount = W.order.filter(i => W.ps[i].state === 'blocked').length;
    const zombieCount = W.order.filter(i => W.ps[i].state === 'zombie').length;
    const activeCount = W.order.filter(i => W.ps[i].state !== 'done').length;

    $('kpis').innerHTML = [
      { l: 'Processes Created', v: W.order.length, sub: `PIDs 100–${W.order[W.order.length - 1]}` },
      { l: 'Runnable', v: r.length, sub: `${activeCount} not terminated` },
      { l: 'Blocked / Zombie', v: `${blockedCount} / ${zombieCount}`, sub: 'waiting or unreaped' },
      { l: 'Steps Executed', v: W.steps.length, sub: fin ? 'execution complete' : 'in progress' }
    ].map(k => `<div class="metric-cell"><div class="metric-top"><span class="metric-label">${k.l}</span></div><div class="metric-val">${k.v}</div><div class="metric-sub">${k.sub}</div></div>`).join('');

    const lines = S.src.split('\n'), marks = {};
    if (S.ok) W.order.forEach(i => { const p = W.ps[i]; if (!p.img && (alive(p) || p.state === 'blocked')) (marks[p.line] = marks[p.line] || []).push(p); });
    const hot = W.last != null && !W.ps[W.last].img ? W.ps[W.last].line : -1;
    $('code').innerHTML = lines.map((s, k) => {
      const m = marks[k + 1] || [];
      return `<li${k + 1 === hot ? ' class="hot"' : ''}><pre>${highlightC(s)}</pre>${m.length ? `<span class="mk">${m.map(p => `<span class="pc-badge ${p.state === 'blocked' ? 'blk' : p.state === 'running' ? 'run' : ''}" style="background:${col(W, p.pid)}" title="${ST[p.state]}">${p.pid}</span>`).join('')}</span>` : ''}</li>`;
    }).join('');

    drawTree();

    $('term').innerHTML = W.out.length
      ? W.out.map(o => `<span${S.colour ? ` style="color:${colText(W, o.pid)}"` : ''} title="from process ${o.pid}">${esc(o.s)}</span>`).join('')
      : '<span class="mute">(no output yet)</span>';

    $('now').innerHTML = (W.last != null ? `<span class="ev-dot" style="background:${col(W, W.last)}"></span>` : '') + esc(dot(W.ev)) + (fin && !W.err && S.i > 0 ? ' <strong>All processes have finished.</strong>' : '');
    $('evStep').textContent = S.i ? `Step ${S.i}` : 'Start';
    $('hist').innerHTML = S.hist.slice(1, S.i + 1).map(w => `<li><span class="ev-dot" style="background:${col(w, w.last)}"></span>${esc(dot(w.ev))}</li>`).join('');
    $('hist').scrollTop = 1e6;

    $('ptab').innerHTML = `<thead><tr><th>PID</th><th>Parent</th><th>State</th><th>Where</th><th>Exit status</th><th>stdout buffer</th><th>Variables</th></tr></thead><tbody>` +
      W.order.map(i => {
        const p = W.ps[i];
        const where = p.img ? 'running ' + p.prog : (p.state === 'zombie' || p.state === 'done') ? '—' : 'line ' + p.line;
        const par = p.ppid === SHELL ? 'shell' : p.ppid === 1 ? `1 (init)${p.par !== 1 ? ', was ' + p.par : ''}` : p.ppid;
        const vars = Object.entries(p.v).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k}=${v}`).join(', ');
        return `<tr><td><span class="pc-badge" style="background:${col(W, i)}">${i}</span></td><td>${esc(par)}</td><td><span class="st-pill ${p.state}">${ST[p.state]}${p.state === 'blocked' ? ' in ' + esc(p.wait.nm) : ''}</span></td><td class="mono">${esc(where)}</td><td class="mono">${p.exit == null ? '—' : p.exit}</td><td class="mono">${p.buf ? esc(q(p.buf)) : '—'}</td><td class="mono" style="white-space:normal">${esc(vars) || '—'}</td></tr>`;
      }).join('') + '</tbody>';

    $('strip').innerHTML = W.steps.length
      ? W.steps.map((pid, k) => `<span style="background:${col(W, pid)}" title="Step ${k + 1}: process ${pid}">${pid}</span>`).join('')
      : '<span class="empty-state">No steps yet</span>';

    $('treeStat').textContent = `${W.order.length} created · ${activeCount} active`;
    $('stepn').textContent = S.ok ? (fin ? `Finished after ${W.steps.length} steps` : `${W.steps.length} steps so far`) : 'Fix the code error to run';

    const manual = S.ok && S.pol === 'manual' && r.length > 1 && !W.err;
    $('pick').hidden = !manual;
    if (manual) {
      $('pick').innerHTML = `<span>Several processes are ready. Choose next:</span>` +
        r.map(i => `<button data-run="${i}" style="background:${col(W, i)}">Run ${i}</button>`).join('');
    }
    $('bBack').disabled = S.i === 0;
    $('bStep').disabled = $('bEnd').disabled = !S.ok || ((fin || !!W.err || manual) && S.i === S.hist.length - 1);
    $('shuffle').hidden = S.pol !== 'random';
  }

  function drawTree() {
    if (!S.hist.length) return;
    const W = S.hist[S.i], s = $('tree'), box = s.parentElement;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const labelColor = isDark ? '#a1a1aa' : '#52525b';
    const linkColor = isDark ? '#3f3f46' : '#cbd5e1';
    const kids = {};
    W.order.forEach(i => { const p = W.ps[i]; if (i !== 100) (kids[p.par] = kids[p.par] || []).push(i); });
    let leaf = 0; const pos = {};
    const lay = (i, d) => {
      const k = kids[i] || [];
      k.forEach(c => lay(c, d + 1));
      pos[i] = { d, x: k.length ? (pos[k[0]].x + pos[k[k.length - 1]].x) / 2 : leaf++ };
    };
    lay(100, 0);
    const maxD = Math.max(...Object.values(pos).map(v => v.d));
    const cw = Math.max((box.clientWidth || 420) - 24, leaf * 74, 240);
    const H = (maxD + 1) * 92 + 20;
    s.setAttribute('width', cw); s.setAttribute('height', H); s.setAttribute('viewBox', `0 0 ${cw} ${H}`);
    const X = i => (pos[i].x + 0.5) * cw / leaf, Y = i => 18 + pos[i].d * 92;
    let h = '';
    W.order.forEach(i => {
      const p = W.ps[i];
      if (i !== 100) {
        const x1 = X(p.par), y1 = Y(p.par) + 34, x2 = X(i), y2 = Y(i);
        const midY = (y1 + y2) / 2;
        h += `<path d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" fill="none" stroke="${linkColor}" stroke-width="1.5"${p.ppid === 1 && p.par !== 1 ? ' stroke-dasharray="4 4"' : ''}/>`;
      }
    });
    W.order.forEach(i => {
      const p = W.ps[i], x = X(i) - 30, y = Y(i), c = col(W, i);
      const fill = p.state === 'zombie' ? '#71717a' : p.state === 'done' ? 'transparent' : c;
      const tc = p.state === 'done' ? labelColor : p.state === 'zombie' ? '#ffffff' : '#111110';
      const stroke = p.state === 'running' ? 'stroke="#dc2626" stroke-width="2.5"'
        : p.state === 'blocked' ? 'stroke="#d97706" stroke-width="2" stroke-dasharray="4 3"'
        : p.state === 'done' ? `stroke="${linkColor}" stroke-width="1.5"` : 'stroke="rgba(0,0,0,0.12)" stroke-width="1"';
      h += `<g><rect x="${x}" y="${y}" width="60" height="34" rx="6" fill="${fill}" ${stroke}/>` +
        `<text x="${X(i)}" y="${y + 22}" text-anchor="middle" font-weight="600" font-size="13.5" fill="${tc}" font-family="JetBrains Mono,monospace">${i}</text>` +
        `<text x="${X(i)}" y="${y + 49}" text-anchor="middle" font-size="11" font-weight="500" fill="${labelColor}" font-family="Inter,sans-serif">${ST[p.state].toLowerCase()}${p.img ? ' · ' + esc(p.prog.split(' ')[0]) : ''}</text></g>`;
    });
    s.innerHTML = h;
  }
  APP.redrawProcTree = () => { if (S.hist.length) { render(); } };

  function explore() {
    if (!S.ok) return;
    const btn = $('explore'); btn.disabled = true; $('outs').innerHTML = '';
    const seen = new Set(), outs = new Map(), stack = [init(MAIN, cfg())];
    let states = 0, cap = 60000, err = null;
    const key = W => JSON.stringify([W.order.map(i => { const p = W.ps[i]; return [p.pc, p.st, p.v, p.state === 'running' ? 'ready' : p.state, p.buf, p.wait, p.ppid, p.prog]; }), W.out.map(o => o.s).join('')]);
    const chunk = () => {
      let n = 0;
      while (stack.length && n < 1500 && states < cap) {
        const W = stack.pop(); const k = key(W); if (seen.has(k)) continue; seen.add(k); states++; n++;
        const r = runnable(W);
        if (!r.length) { const o = W.out.map(o => o.s).join(''); if (!outs.has(o)) outs.set(o, W); continue; }
        for (const id of r) {
          const W2 = clone(W); W2.steps = [];
          try { slice(W2, id, MAIN); } catch (e) { err = e.message; stack.length = 0; break; }
          stack.push(W2);
        }
      }
      $('exStat').textContent = `Explored ${states.toLocaleString()} states…`;
      if (stack.length && states < cap && !err) return setTimeout(chunk, 0);
      btn.disabled = false;
      if (err) { $('exStat').textContent = 'Stopped: ' + err; return; }
      const list = [...outs.entries()];
      $('exStat').textContent = `${list.length} distinct output${list.length !== 1 ? 's' : ''} from ${states.toLocaleString()} explored states` + (states >= cap ? '. Search hit its limit, so there may be more' : '') + '.';
      $('outs').innerHTML = list.slice(0, 60).map(([o, W], k) =>
        `<figure><figcaption>Output ${k + 1}</figcaption><pre>${o ? W.out.map(c => `<span${S.colour ? ` style="color:${colText(W, c.pid)}"` : ''}>${esc(c.s)}</span>`).join('') : '<span class="mute">(nothing printed)</span>'}</pre></figure>`).join('') +
        (list.length > 60 ? `<p class="note">Showing the first 60 of ${list.length}.</p>` : '');
    };
    chunk();
  }

  $('ex').innerHTML = EXS.map((e, i) => `<option value="${i}">${esc(e.name)}</option>`).join('');
  $('ex').addEventListener('change', e => { S.src = EXS[+e.target.value].src; $('src').value = S.src; setEdit(false); compile(); });

  function setEdit(on) {
    S.editing = on; $('src').hidden = !on; $('codeWrap').hidden = on;
    $('edit').textContent = on ? 'Run this code' : 'Edit code';
    if (on) { $('src').value = S.src; $('src').focus(); }
  }
  $('edit').addEventListener('click', () => {
    if (S.editing) { S.src = $('src').value; setEdit(false); compile(); }
    else { stop(); setEdit(true); }
  });
  $('src').addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const t = e.target, a = t.selectionStart; t.setRangeText('    ', a, t.selectionEnd, 'end'); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('edit').click();
  });

  $('bStep').addEventListener('click', () => { stop(); stepFwd(); });
  $('bBack').addEventListener('click', () => { stop(); if (S.i > 0) { S.i--; render(); } });
  $('bReset').addEventListener('click', () => { stop(); S.i = 0; render(); });
  $('bPlay').addEventListener('click', play);
  $('bEnd').addEventListener('click', () => { stop(); let k = 0; while (k++ < 4000 && stepFwd()); });
  $('speed').addEventListener('change', () => { if (S.timer) { stop(); play(); } });
  $('pick').addEventListener('click', e => {
    const b = e.target.closest('[data-run]'); if (!b) return;
    stop(); commit(clone(S.hist[S.i]), +b.dataset.run);
  });
  $('pol').addEventListener('change', e => { stop(); S.pol = e.target.value; S.hist = S.hist.slice(0, S.i + 1); render(); });
  $('shuffle').addEventListener('click', () => { S.seed = (Math.random() * 2 ** 32) >>> 0; compile(); });
  $('lbuf').addEventListener('change', e => { S.lbuf = e.target.checked; compile(); });
  $('xfail').addEventListener('change', e => { S.xfail = e.target.checked; compile(); });
  $('colour').addEventListener('change', e => { S.colour = e.target.checked; render(); });
  $('explore').addEventListener('click', explore);

  document.addEventListener('keydown', e => {
    if (APP.activeView !== 'proc') return;
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowRight') { stop(); stepFwd(); }
    else if (e.key === 'ArrowLeft') { stop(); if (S.i > 0) { S.i--; render(); } }
  });

  const RO = new ResizeObserver(() => { if (S.hist.length && APP.activeView === 'proc') drawTree(); });
  RO.observe($('tree').parentElement);
  compile();
})();
