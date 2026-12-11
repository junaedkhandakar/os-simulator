/* ==========================================================================
   1. CPU SCHEDULING SIMULATOR ENGINE (FCFS, SJF, STCF, RR, MLFQ)
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CpuEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function simulate(P, L, rule, B) {
    const n = L.length, low = n - 1;
    const qOf = l => L[l].alg === 'FCFS' || !(L[l].q > 0) ? Infinity : L[l].q;
    const nm = l => n === 1 ? 'the ready queue' : 'Q' + l;
    const ps = P.map((p, i) => ({ ...p, i, rem: p.burst, lvl: 0, first: null, ct: null }));
    const Q = L.map(() => []), frames = [], gantt = [], fin = [], boosts = [];
    let run = null, t = 0, k = 0, carry = [];
    const tail = (p, l) => { p.lvl = l; Q[l].push(p); };

    while (fin.length < ps.length && t < 5000) {
      const ev = carry; carry = [];
      ps.filter(p => p.arr === t).forEach(p => {
        tail(p, 0);
        ev.push(`${p.id} arrives and joins the tail of ${nm(0)}`);
      });
      if (run && run.used >= qOf(run.p.lvl)) {
        const p = run.p, l = p.lvl, d = Math.min(l + 1, low);
        ev.push(d > l
          ? `${p.id} used its full quantum (${run.used}) in Q${l} → demoted to Q${d}`
          : `${p.id} used its full quantum (${run.used}) → back to the tail of ${nm(l)}` + (n > 1 ? ' (already lowest)' : ''));
        tail(p, d);
        run = null;
      }
      if (n > 1 && B > 0 && t > 0 && t % B === 0 && (Q.some((q, j) => j && q.length) || (run && run.p.lvl > 0))) {
        const all = Q.flat();
        if (run && run.p.lvl > 0) { all.push(run.p); run = null; }
        Q.forEach(q => q.length = 0);
        all.forEach(p => tail(p, 0));
        boosts.push(t);
        ev.push(`Priority boost (every ${B}): all processes move back to Q0`);
      }
      if (run) {
        const p = run.p, l = p.lvl;
        let why = '';
        const h = Q.findIndex((q, j) => j < l && q.length);
        if (h >= 0) why = `${Q[h][0].id} is waiting in higher queue Q${h}`;
        else if (L[l].alg === 'STCF') {
          const s = Q[l].filter(x => x.rem < p.rem).sort((a, b) => a.rem - b.rem)[0];
          if (s) why = `${s.id} needs only ${s.rem} < ${p.rem}`;
        }
        if (why) {
          const d = rule === 'dispatch' ? Math.min(l + 1, low) : l;
          ev.push(`${p.id} preempted${n > 1 ? ' in Q' + l : ''}: ${why} → ` + (d > l ? `demoted to Q${d} (it already had the CPU)` : `back to the tail of ${nm(d)}`));
          tail(p, d);
          run = null;
        }
      }
      if (!run) {
        const l = Q.findIndex(q => q.length);
        if (l >= 0) {
          const q = Q[l];
          let i = 0;
          const sj = L[l].alg === 'SJF' || L[l].alg === 'STCF';
          if (sj) q.forEach((x, j) => { if (x.rem < q[i].rem) i = j; });
          const p = q.splice(i, 1)[0];
          if (p.first === null) p.first = t;
          run = { p, used: 0, k: ++k };
          const qq = qOf(l);
          ev.push(`${p.id} dispatched from ${nm(l)}` +
            (sj ? ` (shortest remaining: ${p.rem})` : ' (head of queue)') +
            (qq < Infinity ? `; may run up to ${Math.min(qq, p.rem)}` : L[l].alg === 'STCF' ? '; runs until done or a shorter job arrives' : '; runs until done' + (n > 1 ? ' or preempted' : '')));
        }
      }
      frames.push({
        t,
        Q: Q.map(q => q.map(x => ({ id: x.id, i: x.i, rem: x.rem }))),
        run: run && { id: run.p.id, i: run.p.i, l: run.p.lvl, used: run.used, q: qOf(run.p.lvl), rem: run.p.rem },
        fin: fin.slice(),
        ev
      });
      if (run) {
        const p = run.p; p.rem--; run.used++;
        const g = gantt[gantt.length - 1];
        if (g && g.k === run.k) g.e = t + 1;
        else gantt.push({ s: t, e: t + 1, id: p.id, i: p.i, l: p.lvl, k: run.k });
        if (!p.rem) { p.ct = t + 1; fin.push(p.id); carry.push(`${p.id} finishes at t = ${t + 1}`); run = null; }
      } else {
        const g = gantt[gantt.length - 1];
        if (g && g.id == null) g.e = t + 1;
        else gantt.push({ s: t, e: t + 1, id: null, l: null });
      }
      t++;
    }
    frames.push({ t, Q: L.map(() => []), run: null, fin: fin.slice(), ev: carry.concat(['All processes have finished']) });
    return {
      frames, gantt, boosts, end: t,
      ps: ps.map(p => ({ id: p.id, i: p.i, arr: p.arr, burst: p.burst, ct: p.ct, tat: p.ct - p.arr, wt: p.ct - p.arr - p.burst, rt: p.first - p.arr }))
    };
  }

  /* Tasteful Bauhaus/Observable matte categorical palette (high legibility on light & dark) */
  const PAL = ['#93c5fd', '#fca5a5', '#fcd34d', '#86efac', '#c4b5fd', '#fdba74', '#d4d4d8', '#67e8f9', '#f9a8d4', '#bef264'];
  const LVC = ['#93c5fd', '#d4d4d8', '#fca5a5'];
  const PRI = ['highest priority', 'middle priority', 'lowest priority'];
  const ALGS = ['FCFS', 'SJF', 'STCF', 'RR', 'MLFQ'];
  const LALG = ['RR', 'FCFS', 'SJF', 'STCF'];
  const NAME = { FCFS: 'FCFS', SJF: 'SJF', STCF: 'STCF', RR: 'Round robin', MLFQ: 'MLFQ' };
  const DESC = {
    FCFS: 'First come, first served: the process that arrived first gets the CPU and runs to completion. Simple, but short jobs stuck behind a long one wait (the convoy effect).',
    SJF: 'Shortest job first, non-preemptive: whenever the CPU becomes free, the waiting job with the shortest burst runs to completion. Minimises average waiting time when jobs arrive together.',
    STCF: 'Shortest time-to-completion first (SRTF / preemptive SJF): if a job arrives needing less time than the running job has left, it preempts and takes the CPU.',
    RR: 'Round robin: each job runs for at most one time quantum, then returns to the tail of the ready queue. Good response time, though longer jobs finish later.',
    MLFQ: 'Multi-level feedback queue: three queues, Q0 highest. New jobs enter Q0 and sink as they use the CPU. Configure each level’s algorithm and quantum, or load a preset.'
  };
  const EX = {
    mix: [[0, 8], [1, 4], [2, 9], [3, 5], [6, 2]],
    short: [[0, 12], [2, 2], [4, 3], [5, 1], [9, 2]],
    late: [[0, 6], [0, 5], [1, 7], [10, 2], [11, 3]],
    convoy: [[0, 10], [1, 1], [2, 1], [3, 2]]
  };
  const MP = {
    s1: [{ alg: 'RR', q: 2 }, { alg: 'RR', q: 4 }, { alg: 'RR', q: 8 }],
    s2: [{ alg: 'RR', q: 2 }, { alg: 'SJF', q: 0 }, { alg: 'FCFS', q: 0 }],
    s3: [{ alg: 'STCF', q: 3 }, { alg: 'RR', q: 4 }, { alg: 'FCFS', q: 0 }],
    s4: [{ alg: 'RR', q: 2 }, { alg: 'RR', q: 4 }, { alg: 'SJF', q: 0 }]
  };
  const mk = a => a.map(([arr, burst], i) => ({ id: 'P' + (i + 1), arr, burst }));
  const cp = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  return { simulate, PAL, LVC, PRI, ALGS, LALG, NAME, DESC, EX, MP, mk, cp, esc };
});
