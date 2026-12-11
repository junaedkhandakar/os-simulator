const test = require('node:test');
const assert = require('node:assert/strict');
const { simulate, EX, MP, mk, cp } = require('../js/cpu-engine.js');

test('FCFS schedules processes in arrival order and exhibits convoy effect', () => {
  const procs = mk(EX.convoy); // [[0,10], [1,1], [2,1], [3,2]]
  const res = simulate(procs, [{ alg: 'FCFS', q: 0 }], 'dispatch', 0);

  assert.equal(res.end, 14);
  assert.deepEqual(res.ps.map(p => p.ct), [10, 11, 12, 14]);
  assert.deepEqual(res.ps.map(p => p.tat), [10, 10, 10, 11]);
  assert.deepEqual(res.ps.map(p => p.wt), [0, 9, 9, 9]);
  assert.deepEqual(res.ps.map(p => p.rt), [0, 9, 9, 9]);
});

test('SJF is non-preemptive and picks shortest burst when CPU becomes free', () => {
  const procs = [
    { id: 'P1', arr: 0, burst: 7 },
    { id: 'P2', arr: 2, burst: 4 },
    { id: 'P3', arr: 4, burst: 1 },
    { id: 'P4', arr: 5, burst: 4 }
  ];
  const res = simulate(procs, [{ alg: 'SJF', q: 0 }], 'dispatch', 0);

  // P1 runs 0..7, then P3 (burst 1) 7..8, then P2 (burst 4, arrived earlier) 8..12, then P4 12..16
  assert.equal(res.end, 16);
  assert.deepEqual(res.gantt.map(g => [g.id, g.s, g.e]), [
    ['P1', 0, 7],
    ['P3', 7, 8],
    ['P2', 8, 12],
    ['P4', 12, 16]
  ]);
});

test('STCF preempts running process when a shorter job arrives', () => {
  const procs = [
    { id: 'P1', arr: 0, burst: 8 },
    { id: 'P2', arr: 1, burst: 4 },
    { id: 'P3', arr: 2, burst: 9 },
    { id: 'P4', arr: 3, burst: 5 }
  ];
  const res = simulate(procs, [{ alg: 'STCF', q: 0 }], 'dispatch', 0);

  // P1 runs 0..1 (rem=7), P2 arrives (4<7) runs 1..5, then P4 (5<7) runs 5..10, then P1 (7<9) 10..17, P3 17..26
  assert.equal(res.end, 26);
  assert.deepEqual(res.gantt.map(g => [g.id, g.s, g.e]), [
    ['P1', 0, 1],
    ['P2', 1, 5],
    ['P4', 5, 10],
    ['P1', 10, 17],
    ['P3', 17, 26]
  ]);
});

test('Round Robin rotates processes every quantum and handles arrivals before quantum expiry', () => {
  const procs = [
    { id: 'P1', arr: 0, burst: 5 },
    { id: 'P2', arr: 2, burst: 3 }
  ];
  const res = simulate(procs, [{ alg: 'RR', q: 2 }], 'dispatch', 0);

  // At t=2: P2 arrives before P1 quantum ends -> queue is [P2, P1]
  assert.equal(res.end, 8);
  assert.deepEqual(res.gantt.map(g => [g.id, g.s, g.e]), [
    ['P1', 0, 2],
    ['P2', 2, 4],
    ['P1', 4, 6],
    ['P2', 6, 7],
    ['P1', 7, 8]
  ]);
});

test('MLFQ demotes across queues and applies priority boost', () => {
  const procs = mk(EX.short); // [[0,12], [2,2], [4,3], [5,1], [9,2]]
  const resNoBoost = simulate(procs, cp(MP.s1), 'dispatch', 0);
  assert.equal(resNoBoost.boosts.length, 0);
  assert.equal(resNoBoost.end, 20);

  const resBoost = simulate(procs, cp(MP.s1), 'dispatch', 10);
  assert.ok(resBoost.boosts.includes(10));
  assert.equal(resBoost.end, 20);
  // Every process completes with valid turnaround/waiting/response metrics
  for (const p of resBoost.ps) {
    assert.ok(p.ct > p.arr);
    assert.equal(p.tat, p.ct - p.arr);
    assert.equal(p.wt, p.tat - p.burst);
    assert.ok(p.rt >= 0);
  }
});

test('CPU idle gaps are recorded in Gantt chart', () => {
  const procs = [
    { id: 'P1', arr: 2, burst: 3 },
    { id: 'P2', arr: 7, burst: 2 }
  ];
  const res = simulate(procs, [{ alg: 'FCFS', q: 0 }], 'dispatch', 0);
  assert.equal(res.end, 9);
  assert.deepEqual(res.gantt.map(g => [g.id, g.s, g.e]), [
    [null, 0, 2],
    ['P1', 2, 5],
    [null, 5, 7],
    ['P2', 7, 9]
  ]);
});
