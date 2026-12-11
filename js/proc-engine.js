/* ==========================================================================
   2. PROCESS API SIMULATOR ENGINE (C Lexer, Parser, Bytecode VM & Scheduler)
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProcEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TYPES = new Set(['int', 'pid_t', 'char', 'long', 'unsigned', 'short', 'const', 'void', 'size_t', 'signed', 'static', 'float', 'double']);
  const SHELL = 99, MAXP = 64;
  class CErr extends Error { constructor(line, msg) { super(`Line ${line}: ${msg}`); this.line = line; } }
  class RErr extends Error {}
  const unesc = c => ({ n: '\n', t: '\t', '0': '\0', '\\': '\\', '"': '"', "'": "'", r: '' }[c] ?? c);

  function lex(src) {
    const T = [], n = src.length, OPS = ['<<=', '>>=', '&&', '||', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '->', '<<', '>>'];
    let i = 0, line = 1;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (/\d/.test(c)) { const m = /^(0[xX][0-9a-fA-F]+|\d+)[uUlL]*/.exec(src.slice(i, i + 40)); T.push({ t: 'num', v: Number(m[1]), line }); i += m[0].length; continue; }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < n && /\w/.test(src[j])) j++; T.push({ t: 'id', v: src.slice(i, j), line }); i = j; continue; }
      if (c === '"') {
        let j = i + 1, s = '';
        while (j < n && src[j] !== '"') {
          if (src[j] === '\n') throw new CErr(line, 'String is missing its closing quote');
          if (src[j] === '\\') { s += unesc(src[j + 1]); j += 2; } else s += src[j++];
        }
        T.push({ t: 'str', v: s, line }); i = j + 1; continue;
      }
      if (c === "'") {
        let j = i + 1, ch;
        if (src[j] === '\\') { ch = unesc(src[j + 1]); j += 2; } else ch = src[j++];
        T.push({ t: 'num', v: ch.charCodeAt(0), line }); i = j + 1; continue;
      }
      const o = OPS.find(o => src.startsWith(o, i)) || c;
      if (!'+-*/%<>=!&|^~?:;,(){}[].'.includes(o[0])) throw new CErr(line, `Unexpected character '${c}'`);
      T.push({ t: 'op', v: o, line }); i += o.length;
    }
    T.push({ t: 'eof', v: '', line });
    return T;
  }

  function parse(T) {
    let p = 0;
    const pk = (o = 0) => T[Math.min(p + o, T.length - 1)];
    const nx = () => T[Math.min(p++, T.length - 1)];
    const is = (v, o = 0) => { const t = pk(o); return t.t !== 'str' && t.t !== 'num' && t.v === v; };
    const eat = v => { if (!is(v)) throw new CErr(pk().line, `Expected '${v}' but found '${pk().v || 'end of code'}'`); return nx(); };
    const isType = () => pk().t === 'id' && TYPES.has(pk().v);
    const block = () => { eat('{'); const body = []; while (!is('}')) { if (pk().t === 'eof') throw new CErr(pk().line, "Missing '}'"); body.push(stmt()); } nx(); return { k: 'block', body }; };

    function stmt() {
      const t = pk(), line = t.line;
      if (is('{')) return block();
      if (is(';')) { nx(); return { k: 'nop' }; }
      if (is('if')) { nx(); eat('('); const c = expr(); eat(')'); const a = stmt(); let b = null; if (is('else')) { nx(); b = stmt(); } return { k: 'if', c, a, b, line }; }
      if (is('while')) { nx(); eat('('); const c = expr(); eat(')'); return { k: 'while', c, body: stmt(), line }; }
      if (is('do')) { nx(); const body = stmt(); eat('while'); eat('('); const c = expr(); eat(')'); eat(';'); return { k: 'do', c, body, line }; }
      if (is('for')) {
        nx(); eat('('); let init = null, c = null, st = null;
        if (isType()) init = decl(); else if (is(';')) nx(); else { init = { k: 'expr', e: expr(), line }; eat(';'); }
        if (!is(';')) c = expr(); eat(';'); if (!is(')')) st = expr(); eat(')');
        return { k: 'for', init, c, st, body: stmt(), line };
      }
      if (is('return')) { nx(); const e = is(';') ? null : expr(); eat(';'); return { k: 'ret', e, line }; }
      if (is('break')) { nx(); eat(';'); return { k: 'brk', line }; }
      if (is('continue')) { nx(); eat(';'); return { k: 'cont', line }; }
      if (isType()) return decl();
      const e = expr(); eat(';'); return { k: 'expr', e, line };
    }

    function decl() {
      const line = pk().line; while (isType()) nx(); const items = [];
      do {
        while (is('*')) nx();
        const nm = nx(); if (nm.t !== 'id') throw new CErr(nm.line, 'Expected a variable name');
        let arr = false, size = null, init = null;
        while (is('[')) { nx(); arr = true; if (!is(']')) size = expr(); eat(']'); }
        if (is('=')) {
          nx();
          if (is('{')) { nx(); const L = []; while (!is('}')) { L.push(assign()); if (is(',')) nx(); else break; } eat('}'); init = { k: 'list', items: L }; }
          else init = assign();
        }
        items.push({ name: nm.v, init, arr, size, line: nm.line });
      } while (is(',') && nx());
      eat(';'); return { k: 'decl', items, line };
    }

    const expr = () => assign();
    function assign() {
      const l = cond();
      if (pk().t === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(pk().v)) {
        const t = nx(), r = assign();
        if (l.k !== 'id' && l.k !== 'idx') throw new CErr(t.line, 'You can only assign to a variable');
        return { k: 'asg', op: t.v, l, r };
      }
      return l;
    }
    function cond() { const c = bin(0); if (is('?')) { nx(); const a = assign(); eat(':'); return { k: 'tern', c, a, b: cond() }; } return c; }
    const LV = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    function bin(i) {
      if (i === LV.length) return unary();
      let l = bin(i + 1);
      while (pk().t === 'op' && LV[i].includes(pk().v)) { const op = nx().v; l = { k: 'bin', op, l, r: bin(i + 1) }; }
      return l;
    }
    function unary() {
      const t = pk();
      if (t.t === 'op') {
        if (['!', '-', '+', '~'].includes(t.v)) { nx(); return { k: 'un', op: t.v, e: unary() }; }
        if (t.v === '++' || t.v === '--') { nx(); return { k: 'inc', pre: true, d: t.v === '++' ? 1 : -1, e: unary() }; }
        if (t.v === '&') { nx(); const e = unary(); if (e.k !== 'id') throw new CErr(t.line, "'&' only works on a variable here"); return { k: 'addr', name: e.v }; }
        if (t.v === '*') { nx(); return unary(); }
        if (t.v === '(' && pk(1).t === 'id' && TYPES.has(pk(1).v)) { nx(); while (!is(')') && pk().t !== 'eof') nx(); nx(); return unary(); }
      }
      return postfix(primary());
    }
    function primary() {
      const t = nx();
      if (t.t === 'num') return { k: 'num', v: t.v };
      if (t.t === 'str') { let s = t.v; while (pk().t === 'str') s += nx().v; return { k: 'str', v: s }; }
      if (t.t === 'id') return { k: 'id', v: t.v, line: t.line };
      if (t.v === '(') { const e = expr(); eat(')'); return e; }
      throw new CErr(t.line, `Unexpected '${t.v || 'end of code'}'`);
    }
    function postfix(e) {
      for (;;) {
        if (is('(')) {
          const t = nx(); if (e.k !== 'id') throw new CErr(t.line, 'Only named functions can be called');
          const args = []; while (!is(')')) { args.push(assign()); if (is(',')) nx(); else break; } eat(')');
          e = { k: 'call', f: e.v, args, line: t.line };
        } else if (is('[')) { nx(); const i = expr(); eat(']'); e = { k: 'idx', a: e, i }; }
        else if (is('++') || is('--')) { e = { k: 'inc', pre: false, d: nx().v === '++' ? 1 : -1, e }; }
        else return e;
      }
    }

    let body = null;
    for (let i = 0; i < T.length - 1; i++) {
      if (T[i].t === 'id' && T[i].v === 'main' && T[i + 1].v === '(') {
        let j = i + 1, d = 0;
        for (; j < T.length; j++) { if (T[j].v === '(') d++; else if (T[j].v === ')' && --d === 0) break; }
        p = j + 1; body = block(); break;
      }
    }
    if (!body) { p = 0; const b = []; while (pk().t !== 'eof') b.push(stmt()); body = { k: 'block', body: b }; }
    return body;
  }

  function gen(ast) {
    const C = [], loops = []; let L = 1;
    const em = (op, a) => { C.push([op, a, L]); return C.length - 1; }, lab = () => C.length, patch = (i, to) => { C[i][1] = to; };
    const CONST = { NULL: 0, EXIT_SUCCESS: 0, EXIT_FAILURE: 1, stdout: 'stdout', stderr: 'stderr', true: 1, false: 0 };

    function X(e) {
      switch (e.k) {
        case 'num': case 'str': em('PUSH', e.v); break;
        case 'id': if (e.v in CONST) em('PUSH', CONST[e.v]); else em('LOAD', e.v); break;
        case 'addr': em('PUSH', { ref: e.name }); break;
        case 'un': X(e.e); em({ '!': 'NOT', '-': 'NEG', '~': 'BNOT', '+': 'NOP' }[e.op]); break;
        case 'bin':
          if (e.op === '&&' || e.op === '||') {
            const J = e.op === '&&' ? 'JZ' : 'JNZ';
            X(e.l); const a = em(J); X(e.r); const b = em(J);
            em('PUSH', e.op === '&&' ? 1 : 0); const c = em('JMP');
            patch(a, lab()); patch(b, lab()); em('PUSH', e.op === '&&' ? 0 : 1); patch(c, lab());
          } else { X(e.l); X(e.r); em('BIN', e.op); }
          break;
        case 'tern': { X(e.c); const j = em('JZ'); X(e.a); const k = em('JMP'); patch(j, lab()); X(e.b); patch(k, lab()); } break;
        case 'asg':
          if (e.l.k === 'idx') {
            if (e.op !== '=' || e.l.a.k !== 'id') throw new CErr(L, 'Only simple array assignment a[i] = x is supported');
            X(e.l.i); X(e.r); em('STOREI', e.l.a.v);
          } else {
            const n = e.l.v;
            if (e.op !== '=') { em('LOAD', n); X(e.r); em('BIN', e.op[0]); } else X(e.r);
            em('DUP'); em('STORE', n);
          }
          break;
        case 'inc': {
          if (e.e.k !== 'id') throw new CErr(L, '++ and -- only work on a variable');
          const n = e.e.v; em('LOAD', n); if (!e.pre) em('DUP'); em('PUSH', e.d); em('BIN', '+'); if (e.pre) em('DUP'); em('STORE', n);
        } break;
        case 'idx': X(e.a); X(e.i); em('INDEX'); break;
        case 'call': call(e); break;
        default: throw new CErr(L, 'Unsupported expression');
      }
    }

    function call(e) {
      const f = e.f, A = e.args, pl = L; L = e.line || L;
      const need = n => { if (A.length < n) throw new CErr(L, `${f}() needs ${n} argument${n > 1 ? 's' : ''}`); };
      const sv = a => a && a.k === 'addr' ? a.name : null;
      switch (f) {
        case 'fork': case 'vfork': em('SYS', { f: 'fork' }); break;
        case 'wait': em('SYS', { f: 'wait', sv: sv(A[0]), any: true }); break;
        case 'waitpid': need(1); X(A[0]); em('SYS', { f: 'wait', sv: sv(A[1]) }); break;
        case 'exit': case '_exit': case '_Exit': A[0] ? X(A[0]) : em('PUSH', 0); em('SYS', { f: 'exit', raw: f !== 'exit' }); break;
        case 'printf': need(1); A.forEach(X); em('SYS', { f: 'printf', n: A.length }); break;
        case 'fprintf': need(2); A.slice(1).forEach(X); em('SYS', { f: 'printf', n: A.length - 1, err: A[0].k === 'id' && A[0].v === 'stderr' }); break;
        case 'puts': need(1); em('PUSH', '%s\n'); X(A[0]); em('SYS', { f: 'printf', n: 2 }); break;
        case 'perror': need(1); em('PUSH', '%s: Error\n'); X(A[0]); em('SYS', { f: 'printf', n: 2, err: true }); break;
        case 'fflush': em('SYS', { f: 'fflush' }); break;
        case 'sleep': case 'usleep': case 'sched_yield': em('SYS', { f: 'sleep' }); break;
        case 'getpid': em('GETPID'); break;
        case 'getppid': em('GETPPID'); break;
        case 'WEXITSTATUS': need(1); X(A[0]); em('WEXIT'); break;
        case 'WIFEXITED': need(1); X(A[0]); em('POP'); em('PUSH', 1); break;
        case 'execl': case 'execlp': case 'execle': case 'execv': case 'execvp': case 'execve': case 'execvpe':
          need(1); A.forEach(X); em('SYS', { f: 'exec', n: A.length, v: f[4] === 'v' }); break;
        default: throw new CErr(L, `${f}() is not supported by this simulator`);
      }
      L = pl;
    }

    function S(s) {
      if (s.line) L = s.line;
      switch (s.k) {
        case 'nop': break;
        case 'block': s.body.forEach(S); break;
        case 'expr': X(s.e); em('POP'); break;
        case 'decl':
          for (const d of s.items) {
            L = d.line;
            if (d.init && d.init.k === 'list') { d.init.items.forEach(X); em('MKARR', d.init.items.length); }
            else if (d.init) X(d.init);
            else if (d.arr) { d.size ? X(d.size) : em('PUSH', 0); em('ZARR'); }
            else em('PUSH', 0);
            em('STORE', d.name);
          }
          break;
        case 'if': { X(s.c); const j = em('JZ'); S(s.a); if (s.b) { const k = em('JMP'); patch(j, lab()); S(s.b); patch(k, lab()); } else patch(j, lab()); } break;
        case 'while': { const top = lab(); X(s.c); const j = em('JZ'); loops.push({ b: [], c: [] }); S(s.body); const lp = loops.pop(); L = s.line; em('JMP', top); patch(j, lab()); lp.b.forEach(i => patch(i, lab())); lp.c.forEach(i => patch(i, top)); } break;
        case 'do': { const top = lab(); loops.push({ b: [], c: [] }); S(s.body); const lp = loops.pop(); const ct = lab(); L = s.line; X(s.c); em('JNZ', top); lp.b.forEach(i => patch(i, lab())); lp.c.forEach(i => patch(i, ct)); } break;
        case 'for': {
          if (s.init) S(s.init); L = s.line; const top = lab(); let j = null; if (s.c) { X(s.c); j = em('JZ'); }
          loops.push({ b: [], c: [] }); S(s.body); const lp = loops.pop(); const ct = lab(); L = s.line;
          if (s.st) { X(s.st); em('POP'); } em('JMP', top); if (j != null) patch(j, lab());
          lp.b.forEach(i => patch(i, lab())); lp.c.forEach(i => patch(i, ct));
        } break;
        case 'ret': s.e ? X(s.e) : em('PUSH', 0); em('SYS', { f: 'exit' }); break;
        case 'brk': case 'cont':
          if (!loops.length) throw new CErr(L, `${s.k === 'brk' ? 'break' : 'continue'} outside a loop`);
          loops[loops.length - 1][s.k === 'brk' ? 'b' : 'c'].push(em('JMP'));
          break;
      }
    }
    S(ast); em('PUSH', 0); em('SYS', { f: 'exit' }); return C;
  }

  const num = v => typeof v === 'number' ? v : v == null ? 0 : 1;
  const truth = v => !(v === 0 || v == null);
  const q = s => '"' + String(s).replace(/\n/g, '\\n').replace(/\t/g, '\\t') + '"';

  function binop(op, l, r, line) {
    if (op === '==' || op === '!=') { const eq = (typeof l === 'object' || typeof r === 'object') ? l === r : l == r; return (op === '==') === eq ? 1 : 0; }
    const a = num(l), b = num(r);
    switch (op) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b;
      case '/': case '%': if (!b) throw new RErr(`Line ${line}: division by zero`); return op === '/' ? Math.trunc(a / b) : a % b;
      case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b);
      case '&': return a & b; case '|': return a | b; case '^': return a ^ b; case '<<': return a << b; case '>>': return a >> b;
    }
  }

  function fmt(args) {
    const f = String(args[0]); let k = 1;
    return f.replace(/%[-+ 0#]*\d*(?:\.\d+)?(?:hh|h|ll|l|z)?([diucsxXp%])/g, (m, c) => {
      if (c === '%') return '%';
      const v = args[k++];
      if (v === undefined) return m;
      if (c === 's') return v === 0 ? '(null)' : String(v);
      if (c === 'c') return String.fromCharCode(num(v));
      if (c === 'x' || c === 'p') return num(v).toString(16);
      if (c === 'X') return num(v).toString(16).toUpperCase();
      return String(Math.trunc(num(v)));
    });
  }

  function fake(prog, argv) {
    const a = argv.slice(1);
    switch (prog) {
      case 'ls': return a.some(x => x.startsWith('-') && x.includes('l')) ? '-rwxr-xr-x 1 student student 16712 a.out\n-rw-r--r-- 1 student student   412 main.c\n' : 'a.out  main.c\n';
      case 'echo': return a.join(' ') + '\n';
      case 'pwd': return '/home/student\n';
      case 'whoami': return 'student\n';
      case 'date': return 'Thu Dec 10 10:00:00 +06 2026\n';
      case 'wc': return '  18  52 412 ' + (a.filter(x => !x.startsWith('-'))[0] || '') + '\n';
      case 'cat': return '(contents of ' + (a[0] || 'stdin') + ')\n';
      case 'true': case 'false': case 'sleep': return '';
      default: return `[output of ${[prog, ...a].join(' ')}]\n`;
    }
  }

  function emit(W, pid, s) {
    if (!s) return;
    const o = W.out[W.out.length - 1];
    if (o && o.pid === pid) o.s += s; else W.out.push({ pid, s });
  }
  function reap(W, q_, z, sv) { z.state = 'done'; q_.st.push(z.pid); if (sv) q_.v[sv] = (num(z.exit) & 255) << 8; }
  function term(W, p, code) {
    p.state = 'zombie'; p.exit = code; p.seq = W.seq++; let t = '', woke = null;
    const kids = W.order.map(i => W.ps[i]).filter(c => c.ppid === p.pid && c.state !== 'done');
    if (kids.length) {
      kids.forEach(c => { c.ppid = 1; if (c.state === 'zombie') c.state = 'done'; });
      t += `. Its ${kids.length > 1 ? 'children' : 'child'} ${kids.map(c => c.pid).join(', ')} ${kids.length > 1 ? 'are' : 'is'} adopted by init (pid 1)`;
    }
    if (p.ppid === 1) { p.state = 'done'; t += '. init reaps it at once'; }
    else if (p.ppid === SHELL) { p.state = 'done'; t += '. The shell reaps it'; }
    else {
      const pa = W.ps[p.ppid];
      if (pa.state === 'blocked' && (pa.wait.t === -1 || pa.wait.t === p.pid)) {
        const nm = pa.wait.nm; reap(W, pa, p, pa.wait.sv); pa.state = 'ready'; pa.wait = null; woke = pa.pid;
        t += `. Parent ${pa.pid} wakes up: ${nm} returns ${p.pid}`;
      } else t += `. It stays a zombie until parent ${pa.pid} calls wait`;
    }
    return { t2: t, woke };
  }

  function sys(W, p, a) {
    const st = p.st, pid = p.pid;
    switch (a.f) {
      case 'fork': {
        if (W.order.length >= MAXP) throw new RErr(`More than ${MAXP} processes were created, so the run stopped (fork bomb guard).`);
        const c = JSON.parse(JSON.stringify(p)); c.pid = W.next++; c.ppid = pid; c.par = pid; c.state = 'ready'; c.wait = null;
        st.push(c.pid); c.st.push(0); W.ps[c.pid] = c; W.order.push(c.pid);
        return { t: `${pid} calls fork() and creates child ${c.pid}. fork returns ${c.pid} in the parent and 0 in the child` + (p.buf ? `. The child also gets a copy of the unflushed buffer ${q(p.buf)}` : ''), child: c.pid };
      }
      case 'wait': {
        const target = a.any ? -1 : num(st.pop()), nm = a.any ? 'wait()' : `waitpid(${target})`;
        const mine = W.order.map(i => W.ps[i]).filter(c => c.ppid === pid && c.state !== 'done' && (target === -1 || c.pid === target));
        const z = mine.filter(c => c.state === 'zombie').sort((x, y) => x.seq - y.seq)[0];
        if (z) { reap(W, p, z, a.sv); return { t: `${pid} ${nm} reaps zombie child ${z.pid} (exit status ${z.exit}) and returns ${z.pid}` }; }
        if (mine.length) {
          p.state = 'blocked'; p.wait = { t: target, sv: a.sv, nm };
          return { t: `${pid} ${nm} blocks, because ${mine.length > 1 ? 'its children ' + mine.map(c => c.pid).join(', ') + ' are' : 'child ' + mine[0].pid + ' is'} still running` };
        }
        st.push(-1); return { t: `${pid} ${nm} returns −1 at once: it has no children to wait for` };
      }
      case 'printf': {
        const args = st.splice(st.length - a.n, a.n), s = fmt(args); st.push(s.length);
        if (a.err || W.unbuf) { emit(W, pid, s); return { t: `${pid} prints ${q(s)}` + (a.err ? ' to stderr, which is unbuffered' : '') }; }
        p.buf += s; const k = p.buf.lastIndexOf('\n');
        if (k >= 0) { const o = p.buf.slice(0, k + 1); p.buf = p.buf.slice(k + 1); emit(W, pid, o); return { t: `${pid} prints ${q(o)}` + (p.buf ? `. ${q(p.buf)} stays in its buffer` : '') }; }
        return { t: `${pid} printf(${q(s)}) has no newline yet, so the text waits in ${pid}’s stdout buffer` };
      }
      case 'fflush':
        st.push(0);
        if (p.buf) { const o = p.buf; p.buf = ''; emit(W, pid, o); return { t: `${pid} fflush(stdout) writes ${q(o)}` }; }
        return { t: `${pid} fflush(stdout): the buffer is already empty` };
      case 'sleep': st.push(0); return { t: `${pid} sleeps and gives up the CPU`, yld: true };
      case 'exit': {
        const code = num(st.pop()); let t = `${pid} exits with status ${code}`;
        if (p.buf) {
          if (a.raw) t += `. _exit does not flush, so ${q(p.buf)} is lost`;
          else { emit(W, pid, p.buf); t += ` after flushing ${q(p.buf)}`; }
          p.buf = '';
        }
        const r = term(W, p, code); return { t: t + r.t2, woke: r.woke };
      }
      case 'exec': {
        const args = st.splice(st.length - a.n, a.n), path = String(args[0]);
        let argv = a.v ? (Array.isArray(args[1]) ? args[1] : []) : args.slice(1);
        const z = argv.findIndex(x => x === 0); if (z >= 0) argv = argv.slice(0, z); argv = argv.map(String);
        const prog = path.split('/').pop(), cmd = (argv.length ? argv : [prog]).join(' ');
        if (W.execFail) { st.push(-1); return { t: `${pid} exec(${q(cmd)}) fails and returns −1, so the code after it runs` }; }
        let t = `${pid} calls exec(${q(cmd)}). Its code is replaced by the ${prog} program, so nothing after exec in main() runs`;
        if (p.buf) { t += `. Unflushed buffer ${q(p.buf)} is thrown away`; p.buf = ''; }
        p.img = [['SYS', { f: 'write', s: fake(prog, argv) }, 0], ['PUSH', 0, 0], ['SYS', { f: 'exit' }, 0]];
        p.pc = 0; p.st = []; p.v = {}; p.prog = cmd; return { t };
      }
      case 'write': emit(W, pid, a.s); return { t: a.s ? `${pid}, now running ${p.prog}, prints ${q(a.s)}` : `${pid} runs ${p.prog}` };
    }
  }

  function slice(W, pid, mainCode) {
    const p = W.ps[pid], C = p.img || mainCode; let n = 0;
    for (;;) {
      if (++n > 20000) throw new RErr(`Process ${pid} ran 20,000 steps without a system call. Is there an infinite loop near line ${p.line}?`);
      const ins = C[p.pc++]; if (!ins) throw new RErr('Program ran past its end');
      const [op, a, line] = ins; if (line) p.line = line; const st = p.st;
      switch (op) {
        case 'PUSH': st.push(a); break;
        case 'LOAD': if (!(a in p.v)) throw new RErr(`Line ${line}: '${a}' is used before it is declared`); st.push(p.v[a]); break;
        case 'STORE': p.v[a] = st.pop(); break;
        case 'STOREI': { const v = st.pop(), i = num(st.pop()); if (!Array.isArray(p.v[a])) throw new RErr(`Line ${line}: '${a}' is not an array`); p.v[a][i] = v; st.push(v); } break;
        case 'DUP': st.push(st[st.length - 1]); break;
        case 'POP': st.pop(); break;
        case 'NOP': break;
        case 'NOT': st.push(truth(st.pop()) ? 0 : 1); break;
        case 'NEG': st.push(-num(st.pop())); break;
        case 'BNOT': st.push(~num(st.pop())); break;
        case 'BIN': { const r = st.pop(), l = st.pop(); st.push(binop(a, l, r, line)); } break;
        case 'JMP': p.pc = a; break;
        case 'JZ': if (!truth(st.pop())) p.pc = a; break;
        case 'JNZ': if (truth(st.pop())) p.pc = a; break;
        case 'INDEX': { const i = num(st.pop()), arr = st.pop(); st.push(Array.isArray(arr) ? (arr[i] ?? 0) : typeof arr === 'string' ? (arr.charCodeAt(i) || 0) : 0); } break;
        case 'MKARR': st.push(st.splice(st.length - a, a)); break;
        case 'ZARR': st.push(Array(Math.max(0, Math.min(num(st.pop()), 1000))).fill(0)); break;
        case 'GETPID': st.push(p.pid); break;
        case 'GETPPID': st.push(p.ppid); break;
        case 'WEXIT': st.push((num(st.pop()) >> 8) & 255); break;
        case 'SYS': return sys(W, p, a);
      }
    }
  }

  const alive = p => p && (p.state === 'ready' || p.state === 'running');
  const runnable = W => W.order.filter(i => alive(W.ps[i]));
  function init(mainCode, cfg) {
    const W = { ps: {}, order: [100], next: 101, seq: 0, out: [], ready: [], cur: 100, steps: [], ev: 'The program starts as process 100. Its parent is the shell.', last: null, rs: cfg.seed >>> 0, unbuf: !cfg.lbuf, execFail: cfg.xfail, err: null };
    W.ps[100] = { pid: 100, ppid: SHELL, par: SHELL, pc: 0, st: [], v: {}, state: 'ready', buf: '', wait: null, exit: null, seq: null, line: mainCode[0] ? mainCode[0][2] : 1, img: null, prog: null };
    return W;
  }
  function nextPid(W, pol) {
    const r = runnable(W); if (!r.length) return null;
    if (pol === 'random') { W.rs = (Math.imul(W.rs, 1664525) + 1013904223) >>> 0; return r[(W.rs >>> 8) % r.length]; }
    if (pol === 'manual') return r.length === 1 ? r[0] : undefined;
    if (W.cur != null && alive(W.ps[W.cur])) return W.cur;
    W.ready = W.ready.filter(i => alive(W.ps[i]));
    r.forEach(i => { if (!W.ready.includes(i)) W.ready.push(i); });
    return W.ready[0];
  }
  function step(W, pol, pid, mainCode) {
    const p = W.ps[pid];
    W.order.forEach(i => { if (W.ps[i].state === 'running') W.ps[i].state = 'ready'; });
    p.state = 'running'; W.ready = W.ready.filter(i => i !== pid);
    const e = slice(W, pid, mainCode); W.steps.push(pid); const still = p.state === 'running';
    if (e.child != null) {
      if (pol === 'child') { if (still) W.ready.unshift(pid); W.cur = e.child; }
      else { W.ready.push(e.child); W.cur = still ? pid : null; }
    } else W.cur = still ? pid : null;
    if (e.woke != null) W.ready.push(e.woke);
    if (W.cur === pid && (pol === 'rr' || e.yld)) { W.ready.push(pid); W.cur = null; }
    W.ev = e.t; W.last = pid; return e;
  }

  return { SHELL, MAXP, CErr, RErr, lex, parse, gen, q, alive, runnable, init, nextPid, step, slice };
});
