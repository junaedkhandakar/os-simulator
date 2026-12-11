/* ==========================================================================
   1. CPU SCHEDULING SIMULATOR UI
   ========================================================================== */
(function initCpuSimulator() {
  const { simulate, PAL, LVC, PRI, ALGS, LALG, NAME, DESC, EX, MP, mk, cp, esc } = window.CpuEngine;
  const $ = id => document.getElementById('cpu-' + id);

  const S = { procs: mk(EX.mix), alg: 'FCFS', rrq: 2, mlfq: cp(MP.s1), rule: 'dispatch', boost: 0, t: 0, timer: null, R: null };
  const cfgFor = a => a === 'MLFQ' ? S.mlfq : a === 'RR' ? [{ alg: 'RR', q: S.rrq }] : [{ alg: a, q: 0 }];
  const run = a => simulate(S.procs, cfgFor(a), S.rule, a === 'MLFQ' ? S.boost : 0);
  const chip = (p, sub) => `<span class="p-chip" style="background:${PAL[p.i % 10]}">${esc(p.id)}${sub != null ? `<small>${esc(sub)}</small>` : ''}</span>`;

  function renderSetup() {
    const M = S.alg === 'MLFQ';
    [...$('tabs').children].forEach(b => b.setAttribute('aria-selected', String(b.dataset.a === S.alg)));
    $('desc').textContent = DESC[S.alg];
    $('resName').textContent = NAME[S.alg];
    $('mbar').hidden = !M;
    $('lanes').classList.toggle('one', !M);
    if (!M) {
      const sub = { FCFS: 'in arrival order', SJF: 'shortest burst picked', STCF: 'shortest remaining picked', RR: 'circular, one quantum each' }[S.alg];
      $('lanes').innerHTML = `<div class="lane"><div class="lh"><b>Ready queue</b><small>${sub}</small>` +
        (S.alg === 'RR' ? `<div class="cfg"><label>Quantum <input type="number" min="1" max="99" id="cpu-rrq" value="${S.rrq}" aria-label="Time quantum"></label></div>` : '') +
        `</div><div class="lq" id="cpu-q0"></div></div>`;
    } else {
      $('lanes').innerHTML = S.mlfq.map((c, l) =>
        `<div class="lane"><div class="lh"><div><b class="mono">Q${l}</b> <small>${PRI[l]}</small></div><div class="cfg">` +
        `<select data-l="${l}" data-k="alg" aria-label="Q${l} algorithm">${LALG.map(a => `<option${a === c.alg ? ' selected' : ''}>${a}</option>`).join('')}</select>` +
        `<label>q <input type="number" min="1" max="99" data-l="${l}" data-k="q" aria-label="Q${l} time quantum" value="${c.q > 0 && c.alg !== 'FCFS' ? c.q : ''}" placeholder="∞"${c.alg === 'FCFS' ? ' disabled' : ''}></label>` +
        `</div></div><div class="lq" id="cpu-q${l}"></div></div>`).join('');
    }
    const key = Object.keys(MP).find(k => JSON.stringify(MP[k]) === JSON.stringify(S.mlfq));
    $('mPreset').value = key || 'custom';
    $('gNote').textContent = M
      ? 'The lower strip shows which queue each slice ran from: Q0 blue, Q1 neutral, Q2 red. Dashed lines mark priority boosts.'
      : 'Each block is one continuous run on the CPU. Hatched blocks represent idle time.';
  }

  function renderWL() {
    $('wl').innerHTML = S.procs.map((p, i) =>
      `<tr><td><span class="p-chip" style="background:${PAL[i % 10]};min-width:40px;height:28px;font-size:12.5px">${esc(p.id)}</span></td>` +
      `<td><input type="number" min="0" max="999" data-i="${i}" data-k="arr" value="${p.arr}" aria-label="${esc(p.id)} arrival"></td>` +
      `<td><input type="number" min="1" max="99" data-i="${i}" data-k="burst" value="${p.burst}" aria-label="${esc(p.id)} burst"></td>` +
      `<td style="text-align:right"><button class="btn-danger-ghost" data-del="${i}" aria-label="Remove ${esc(p.id)}"${S.procs.length < 2 ? ' disabled' : ''}>Remove</button></td></tr>`).join('');
    $('add').disabled = S.procs.length >= 10;
  }

  function recompute(keep) {
    S.R = run(S.alg);
    S.t = keep ? Math.min(S.t, S.R.end) : 0;
    $('scrub').max = S.R.end;
    renderResults();
    renderFrame();
  }

  function renderFrame() {
    const R = S.R, f = R.frames[Math.min(S.t, R.frames.length - 1)], M = S.alg === 'MLFQ';
    $('clk').textContent = S.t;
    $('clkEnd').textContent = `/ ${R.end}`;
    $('scrub').value = S.t;
    f.Q.forEach((q, l) => {
      $('q' + l).innerHTML = q.length
        ? `<span class="head-tag">head →</span>` + q.map(p => chip(p, 'rem ' + p.rem)).join('')
        : `<span class="empty-state">empty</span>`;
    });
    const r = f.run;
    const pill = $('statePill'), lbl = $('stateLabel');
    if (r) {
      pill.className = 'cpu-state-pill'; lbl.textContent = 'RUNNING';
      $('die').innerHTML = `<div>${chip(r, M ? 'Q' + r.l : 'rem ' + r.rem)}<div class="note" style="margin-top:7px">running <strong>${esc(r.id)}</strong> during <span class="mono">[${S.t}, ${S.t + 1}]</span></div></div>`;
      $('slice').style.width = (r.q < Infinity ? (r.used + 1) / r.q * 100 : 100) + '%';
      $('sliceTxt').textContent = r.q < Infinity
        ? `Slice: unit ${r.used + 1} of ${r.q} · ${r.rem - 1} left after this unit`
        : `No quantum · ${r.rem - 1} left after this unit`;
    } else {
      const finished = S.t >= R.end;
      pill.className = 'cpu-state-pill ' + (finished ? 'done' : 'idle');
      lbl.textContent = finished ? 'DONE' : 'IDLE';
      $('die').innerHTML = `<span class="empty-state">${finished ? 'All processes finished' : 'CPU idle'}</span>`;
      $('slice').style.width = '0';
      $('sliceTxt').textContent = finished ? `Last process finished at t = ${R.end}` : 'Nothing is ready to run';
    }
    $('done').innerHTML = f.fin.length
      ? f.fin.map(id => chip(R.ps.find(p => p.id === id))).join('')
      : '<span class="empty-state">none yet</span>';
    $('logT').textContent = `At t = ${S.t}`;
    $('log').innerHTML = (f.ev.length ? f.ev : [r ? `${r.id} keeps running` : 'CPU idle']).map(e => `<li>${esc(e)}</li>`).join('');
    if (M) {
      const n = R.boosts.length, nx = (Math.floor(S.t / (S.boost || 1)) + 1) * S.boost;
      $('boostTxt').textContent = !S.boost
        ? 'Boost is off. Long jobs that sink to Q2 can starve while short jobs keep arriving.'
        : `At every multiple of ${S.boost}, all processes below Q0 move back to Q0. ` + (S.t < R.end ? `Next check at t = ${nx}. ` : '') + `${n} boost${n === 1 ? '' : 's'} in this run.`;
    }
    renderGantt();
    $('bPlay').textContent = S.timer ? 'Pause' : 'Play';
  }

  function renderGantt() {
    const R = S.R, E = Math.max(1, R.end), t = S.t, x = v => (v / E * 100) + '%', M = S.alg === 'MLFQ';
    const segs = R.gantt.filter(g => g.s < t), ts = new Set([0]);
    const row = lv => segs.map(g => {
      const e = Math.min(g.e, t); ts.add(e);
      if (g.id == null) return `<div class="seg idle" style="left:${x(g.s)};width:${x(e - g.s)}" title="Idle [${g.s}, ${e}]">${lv ? '' : 'idle'}</div>`;
      return `<div class="seg" style="left:${x(g.s)};width:${x(e - g.s)};background:${lv ? LVC[g.l] : PAL[g.i % 10]}" title="${esc(g.id)}${M ? ' (Q' + g.l + ')' : ''}: [${g.s}, ${e}] (${e - g.s}u)">${lv ? 'Q' + g.l : esc(g.id)}</div>`;
    }).join('');
    const a = row(false);
    const b = M ? `<div class="grow lv"><span class="rl">Level</span>${row(true)}</div>` : '';
    $('gin').style.minWidth = `calc(48px + max(100% - 48px, ${E * 28}px))`;
    $('gin').innerHTML = `<div class="grow"><span class="rl">CPU</span>${a}</div>${b}<div class="ticks">${[...ts].sort((p, q) => p - q).map(v => `<b style="left:${x(v)}">${v}</b>`).join('')}</div>` +
      R.boosts.filter(v => v <= t).map(v => `<div class="bst" style="left:calc(48px + (100% - 48px) * ${v / E})"><span>boost</span></div>`).join('') +
      (t < E ? `<div class="now-line" style="left:calc(48px + (100% - 48px) * ${t / E})"></div>` : '');
  }

  const avg = R => {
    const n = R.ps.length, a = k => R.ps.reduce((s, p) => s + p[k], 0) / n;
    return { tat: a('tat'), wt: a('wt'), rt: a('rt'), end: R.end };
  };
  const f2 = v => (Math.round(v * 100) / 100).toString();

  function renderResults() {
    const R = S.R, m = avg(R);
    const A = ALGS.map(a => avg(run(a))), best = k => Math.min(...A.map(v => v[k]));
    const busy = R.ps.reduce((s, p) => s + p.burst, 0);
    const util = R.end > 0 ? Math.round((busy / R.end) * 100) : 0;

    $('kpis').innerHTML = [
      { l: 'Avg Turnaround', v: f2(m.tat), sub: 'completion − arrival', win: m.tat === best('tat') },
      { l: 'Avg Waiting', v: f2(m.wt), sub: 'ready queue time', win: m.wt === best('wt') },
      { l: 'Avg Response', v: f2(m.rt), sub: 'time to first run', win: m.rt === best('rt') },
      { l: 'CPU Utilization', v: util + '%', sub: `${busy} / ${R.end} busy units`, win: false }
    ].map(k => `<div class="metric-cell"><div class="metric-top"><span class="metric-label">${k.l}</span>${k.win ? '<span class="best-tag">Best</span>' : ''}</div><div class="metric-val">${k.v}</div><div class="metric-sub">${k.sub}</div></div>`).join('');

    $('res').innerHTML = `<thead><tr><th>Process</th><th>Arrival</th><th>Burst</th><th>Completion</th><th>Turnaround</th><th>Waiting</th><th>Response</th></tr></thead><tbody>` +
      R.ps.map(p => `<tr><td><span class="p-chip" style="background:${PAL[p.i % 10]};min-width:34px;height:24px;font-size:12px">${esc(p.id)}</span></td><td>${p.arr}</td><td>${p.burst}</td><td>${p.ct}</td><td>${p.tat}</td><td>${p.wt}</td><td>${p.rt}</td></tr>`).join('') +
      `</tbody><tfoot><tr><td>Average</td><td></td><td></td><td></td><td>${f2(m.tat)}</td><td>${f2(m.wt)}</td><td>${f2(m.rt)}</td></tr></tfoot>`;

    const hd = a => a === 'RR' ? `RR (${S.rrq})` : a;
    $('cmp').innerHTML = `<thead><tr><th>Average</th>${ALGS.map(a => `<th class="${a === S.alg ? 'cur' : ''}">${hd(a)}</th>`).join('')}</tr></thead><tbody>` +
      [['tat', 'Turnaround'], ['wt', 'Waiting'], ['rt', 'Response']].map(([k, l]) =>
        `<tr><td>${l}</td>${A.map(v => `<td class="${v[k] === best(k) ? 'win' : ''}">${f2(v[k])}</td>`).join('')}</tr>`).join('') + `</tbody>`;
  }

  function stop() { clearInterval(S.timer); S.timer = null; $('bPlay').textContent = 'Play'; }
  APP.stopCpu = stop;

  function play() {
    if (S.timer) { stop(); return; }
    if (S.t >= S.R.end) S.t = 0;
    S.timer = setInterval(() => {
      if (S.t >= S.R.end) { stop(); return; }
      S.t++;
      renderFrame();
    }, 1000 / +$('speed').value);
    renderFrame();
  }

  const go = v => { S.t = Math.max(0, Math.min(S.R.end, v)); renderFrame(); };
  const redo = () => { stop(); recompute(false); };

  $('gin').addEventListener('touchstart', e => {
    if (!e.touches || !e.touches.length) return;
    const rect = $('gin').getBoundingClientRect();
    const trackW = Math.max(1, rect.width - 48);
    const ratio = Math.max(0, Math.min(1, (e.touches[0].clientX - rect.left - 48) / trackW));
    stop();
    go(Math.round(ratio * S.R.end));
  }, { passive: true });

  $('gin').addEventListener('click', e => {
    const rect = $('gin').getBoundingClientRect();
    const trackW = Math.max(1, rect.width - 48);
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - 48) / trackW));
    stop();
    go(Math.round(ratio * S.R.end));
  });

  $('bPlay').addEventListener('click', play);
  $('bStep').addEventListener('click', () => { stop(); go(S.t + 1); });
  $('bBack').addEventListener('click', () => { stop(); go(S.t - 1); });
  $('bReset').addEventListener('click', () => { stop(); go(0); });
  $('bEnd').addEventListener('click', () => { stop(); go(S.R.end); });
  $('scrub').addEventListener('input', e => { stop(); go(+e.target.value); });
  $('speed').addEventListener('change', () => { if (S.timer) { stop(); play(); } });

  document.addEventListener('keydown', e => {
    if (APP.activeView !== 'cpu') return;
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowRight') { stop(); go(S.t + 1); }
    else if (e.key === 'ArrowLeft') { stop(); go(S.t - 1); }
    else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); play(); }
  });

  const setAlg = a => { if (!ALGS.includes(a)) a = 'FCFS'; stop(); S.alg = a; renderSetup(); recompute(false); };
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) setAlg(b.dataset.a); });

  $('lanes').addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'cpu-rrq') { const v = Math.max(1, Math.min(99, parseInt(el.value, 10) || 1)); el.value = v; S.rrq = v; return redo(); }
    const c = S.mlfq[+el.dataset.l]; if (!c) return;
    if (el.dataset.k === 'alg') { c.alg = el.value; if (c.alg === 'RR' && !(c.q > 0)) c.q = 4; }
    else { const v = parseInt(el.value, 10); c.q = v > 0 ? Math.min(v, 99) : 0; if (c.alg === 'RR' && !c.q) c.q = 1; }
    renderSetup(); redo();
  });

  $('mPreset').addEventListener('change', e => { if (MP[e.target.value]) { S.mlfq = cp(MP[e.target.value]); renderSetup(); redo(); } });
  $('rule').addEventListener('change', e => { S.rule = e.target.value; redo(); });
  const setBoost = () => { const el = $('boost'), v = Math.max(1, Math.min(999, parseInt(el.value, 10) || 1)); el.value = v; S.boost = $('boostOn').checked ? v : 0; redo(); };
  $('boost').addEventListener('change', () => { $('boostOn').checked = true; setBoost(); });
  $('boostOn').addEventListener('change', setBoost);

  $('wl').addEventListener('change', e => {
    const el = e.target, p = S.procs[+el.dataset.i]; if (!p) return;
    let v = parseInt(el.value, 10);
    v = el.dataset.k === 'arr' ? Math.max(0, Math.min(999, v || 0)) : Math.max(1, Math.min(99, v || 1));
    p[el.dataset.k] = v; el.value = v; redo();
  });
  $('wl').addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    S.procs.splice(+b.dataset.del, 1); S.procs.forEach((p, i) => p.id = 'P' + (i + 1)); renderWL(); redo();
  });
  $('add').addEventListener('click', () => {
    if (S.procs.length >= 10) return;
    const last = S.procs[S.procs.length - 1];
    S.procs.push({ id: 'P' + (S.procs.length + 1), arr: last ? last.arr + 1 : 0, burst: 3 });
    renderWL(); redo();
  });
  $('preset').addEventListener('change', e => { S.procs = mk(EX[e.target.value]); renderWL(); redo(); });

  renderWL();
  setAlg('FCFS');
})();
