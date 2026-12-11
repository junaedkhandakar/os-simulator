/* ==========================================================================
   2. PROCESS API SIMULATOR EXAMPLE PROGRAMS
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PROC_EXAMPLES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return [
    {
      name: 'fork + wait',
      src: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    printf("Start: pid %d\\n", getpid());
    int rc = fork();
    if (rc < 0) {
        fprintf(stderr, "fork failed\\n");
        exit(1);
    } else if (rc == 0) {
        printf("Child: pid %d, parent %d\\n", getpid(), getppid());
    } else {
        int wc = wait(NULL);
        printf("Parent of %d: wait returned %d\\n", rc, wc);
    }
    return 0;
}`
    },
    {
      name: 'nested fork with a variable',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    int x = 10;
    if (fork() == 0) {            // fork 1
        x = x + 5;
        if (fork() == 0) {        // fork 2
            x = x * 2;
            printf("C2: x = %d\\n", x);
        } else {
            printf("C1: x = %d\\n", x);
        }
    } else {
        x = x - 3;
        printf("P: x = %d\\n", x);
    }
    return 0;
}`
    },
    {
      name: 'fork without wait',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    printf("Start: pid %d\\n", getpid());
    int rc = fork();
    if (rc == 0) {
        printf("Child: pid %d\\n", getpid());
    } else {
        printf("Parent of %d\\n", rc);
    }
    return 0;
}`
    },
    {
      name: 'three forks in a row',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    fork();
    fork();
    fork();
    printf("hello from %d\\n", getpid());
    return 0;
}`
    },
    {
      name: 'fork in a loop',
      src: `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    for (int i = 0; i < 3; i++) {
        if (fork() == 0) {
            printf("child %d made in iteration %d\\n", getpid(), i);
        }
    }
    while (wait(NULL) > 0);
    return 0;
}`
    },
    {
      name: 'fork() && fork() || fork()',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    fork() && fork() || fork();
    printf("X from %d\\n", getpid());
    return 0;
}`
    },
    {
      name: 'exec in the child',
      src: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        char *args[] = {"ls", "-l", NULL};
        execvp(args[0], args);
        printf("this runs only if exec fails\\n");
        exit(1);
    }
    int status;
    waitpid(pid, &status, 0);
    printf("child %d finished with status %d\\n", pid, WEXITSTATUS(status));
    return 0;
}`
    },
    {
      name: 'exit status',
      src: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int status;
    if (fork() == 0) {
        printf("child working\\n");
        exit(7);
    }
    wait(&status);
    printf("child exited with %d\\n", WEXITSTATUS(status));
    return 0;
}`
    },
    {
      name: 'printf buffering trap',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    printf("A");
    fork();
    printf("B\\n");
    return 0;
}`
    },
    {
      name: 'orphan',
      src: `#include <stdio.h>
#include <unistd.h>

int main() {
    if (fork() == 0) {
        sleep(1);
        printf("child: my parent is now %d\\n", getppid());
        return 0;
    }
    printf("parent %d exits without waiting\\n", getpid());
    return 0;
}`
    },
    {
      name: 'zombie',
      src: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child exits\\n");
        exit(0);
    }
    sleep(1);
    printf("parent: child %d is a zombie until I wait\\n", pid);
    wait(NULL);
    printf("parent: child reaped\\n");
    return 0;
}`
    }
  ];
});
