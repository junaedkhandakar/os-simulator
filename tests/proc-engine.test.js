const test = require('node:test');
const assert = require('node:assert/strict');
const { lex, parse, gen, init, nextPid, step, runnable, CErr } = require('../js/proc-engine.js');

function runProgram(src, opts = {}) {
  const pol = opts.pol || 'parent';
  const lbuf = opts.lbuf !== undefined ? opts.lbuf : true;
  const xfail = opts.xfail !== undefined ? opts.xfail : false;
  const code = gen(parse(lex(src)));
  const W = init(code, { seed: 12345, lbuf, xfail });
  let guard = 0;
  while (runnable(W).length && guard++ < 500) {
    let pid = nextPid(W, pol);
    if (pid == null) pid = runnable(W)[0];
    step(W, pol, pid, code);
  }
  return W;
}

const outText = W => W.out.map(o => o.s).join('');

test('fork + wait runs parent and child and reaps child cleanly', () => {
  const src = `
    #include <stdio.h>
    #include <unistd.h>
    #include <sys/wait.h>
    int main() {
      printf("Start: pid %d\\n", getpid());
      int rc = fork();
      if (rc == 0) {
        printf("Child: pid %d, parent %d\\n", getpid(), getppid());
      } else {
        int wc = wait(NULL);
        printf("Parent of %d: wait returned %d\\n", rc, wc);
      }
      return 0;
    }
  `;
  const W = runProgram(src, { pol: 'parent' });
  assert.equal(outText(W), 'Start: pid 100\nChild: pid 101, parent 100\nParent of 101: wait returned 101\n');
  assert.equal(W.ps[101].state, 'done');
  assert.equal(W.ps[100].state, 'done');
});

test('fork copies process variables independently (copy-on-write semantics)', () => {
  const src = `
    int main() {
      int x = 10;
      if (fork() == 0) {
        x = x + 5;
        printf("C:%d\\n", x);
      } else {
        wait(NULL);
        x = x - 3;
        printf("P:%d\\n", x);
      }
      return 0;
    }
  `;
  const W = runProgram(src, { pol: 'parent' });
  assert.equal(outText(W), 'C:15\nP:7\n');
});

test('three forks in a row creates 8 processes (2^3)', () => {
  const src = `
    int main() {
      fork();
      fork();
      fork();
      printf("hi\\n");
      return 0;
    }
  `;
  const W = runProgram(src, { pol: 'parent' });
  assert.equal(W.order.length, 8);
  assert.equal(outText(W).trim().split('\n').length, 8);
});

test('short-circuiting fork() && fork() || fork() creates 5 processes', () => {
  const src = `
    int main() {
      fork() && fork() || fork();
      printf("X\\n");
      return 0;
    }
  `;
  const W = runProgram(src, { pol: 'parent' });
  assert.equal(W.order.length, 5);
});

test('execvp replaces process image on success and falls through on failure', () => {
  const src = `
    int main() {
      pid_t pid = fork();
      if (pid == 0) {
        char *args[] = {"echo", "hello", "world", NULL};
        execvp(args[0], args);
        printf("exec failed\\n");
        exit(2);
      }
      int status;
      waitpid(pid, &status, 0);
      printf("status=%d\\n", WEXITSTATUS(status));
      return 0;
    }
  `;
  const okRun = runProgram(src, { xfail: false });
  assert.equal(outText(okRun), 'hello world\nstatus=0\n');

  const failRun = runProgram(src, { xfail: true });
  assert.equal(outText(failRun), 'exec failed\nstatus=2\n');
});

test('line-buffered stdout copies unflushed buffer across fork, _exit skips flush', () => {
  const src = `
    int main() {
      printf("A");
      fork();
      printf("B\\n");
      return 0;
    }
  `;
  const buffered = runProgram(src, { lbuf: true });
  assert.equal(outText(buffered), 'AB\nAB\n');

  const unbuffered = runProgram(src, { lbuf: false });
  assert.equal(outText(unbuffered), 'AB\nB\n');

  const rawExit = `
    int main() {
      printf("lost");
      _exit(0);
    }
  `;
  const raw = runProgram(rawExit, { lbuf: true });
  assert.equal(outText(raw), '');
});

test('orphan child is adopted by init (pid 1)', () => {
  const src = `
    int main() {
      if (fork() == 0) {
        sleep(1);
        printf("ppid=%d\\n", getppid());
        return 0;
      }
      return 0;
    }
  `;
  const W = runProgram(src, { pol: 'parent' });
  assert.equal(outText(W), 'ppid=1\n');
});

test('syntax error throws CErr with line number', () => {
  assert.throws(
    () => parse(lex('int main() {\n  int x = ;\n}')),
    err => err instanceof CErr && err.line === 2
  );
});
