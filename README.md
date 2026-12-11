# OS Simulators

An interactive, zero-dependency, single-file web application for visualizing **CPU Scheduling** algorithms and the **POSIX Process API** (`fork`, `wait`, `exec`, `exit`).

Built as a self-contained static app (`index.html`) with a light and graphite-dark theme, responsive mobile layout, and step-by-step execution controls.

---

## Features

### 01. CPU Scheduling Simulator
- **Supported Algorithms**:
  - **FCFS** (First Come, First Served)
  - **SJF** (Shortest Job First, non-preemptive)
  - **STCF** (Shortest Time-to-Completion First / preemptive SJF)
  - **Round Robin (RR)** with configurable time quantum
  - **MLFQ** (3-level Multi-Level Feedback Queue: `Q0`, `Q1`, `Q2`)
    - Per-level algorithm (`RR`, `FCFS`, `SJF`, `STCF`) and quantum configuration
    - 4 built-in presets (`Scene 1`–`Scene 4`)
    - Demotion rule toggle: dispatch-based (course Rule 4) vs. full-allotment (OSTEP)
    - Configurable periodic priority boost
- **Interactive Visualization**:
  - Live CPU core display, ready queue lanes, finished list, and per-tick event log
  - Clickable/scrubbable **Gantt chart** (including MLFQ level strip and boost markers)
  - Playback controls: `Reset`, `Back`, `Play`/`Pause`, `Step`, `End`, time scrubber, and `0.5×`–`4×` speed
  - Keyboard shortcuts: `←` / `→` to step, `Space` to play/pause
- **Metrics & Workloads**:
  - Live KPI strip: Average Turnaround, Average Waiting, Average Response, and CPU Utilization
  - Per-process results table and side-by-side comparison across all 5 algorithms
  - Editable workload table (up to 10 processes) with 4 teaching presets (*Textbook mix*, *One long job, many short ones*, *Late arrivals*, *Convoy effect*)

### 02. Process API Simulator
- **Built-in C Subset Compiler & Bytecode VM**:
  - Client-side lexer, recursive-descent parser, bytecode generator, and virtual machine (`lex` → `parse` → `gen` → `slice`)
  - Supports `fork` / `vfork`, `wait` / `waitpid`, `exit` / `_exit`, `exec*` (`execl`, `execlp`, `execv`, `execvp`, etc.), `getpid`, `getppid`, `sleep`, `WEXITSTATUS`, `WIFEXITED`
  - Supports `printf`, `fprintf(stderr, ...)`, `puts`, `perror`, `fflush(stdout)`, variables, arrays, `if/else`, `for`, `while`, `do...while`, `break`, `continue`, `return`, and short-circuiting `&&` / `||`
- **11 Built-in Example Programs** + live C code editor with syntax highlighting:
  - `fork + wait`, `nested fork with a variable`, `fork without wait`, `three forks in a row`, `fork in a loop`, `fork() && fork() || fork()`, `exec in the child`, `exit status`, `printf buffering trap`, `orphan`, and `zombie`
- **Process Tree & State Inspection**:
  - Dynamic SVG **Process Tree** showing `running`, `ready`, `blocked`, `zombie`, and `terminated` states, plus `init` (PID 1) adoption of orphans
  - Scheduling policy selector: Parent first, Child first, Round robin, Random order, or Manual step-by-step selection
  - Toggles for line-buffered `stdout` and simulated `exec` failure
  - Process table (PID, Parent, State, Line/Program, Exit status, `stdout` buffer, Variables), colour-coded console output, and per-step execution strip
- **All Possible Outputs Explorer**:
  - Explores scheduling interleavings (up to 60,000 states) to collect and display every distinct console output

---

## Getting Started

No build tools, package managers, or backend server are required.

1. Clone the repository:
   ```bash
   git clone https://github.com/junaedkhandakar/os-simulator.git
   cd os-simulator
   ```
2. Open `index.html` directly in any modern web browser.

---

## Project Structure

```text
OS-simulator/
├── index.html              # Semantic HTML shell linking modular CSS and JS
├── css/
│   ├── base.css            # Design tokens (light/dark), layout, controls, tables, footer
│   ├── cpu.css             # CPU Scheduling Simulator styles and Gantt chart
│   ├── proc.css            # Process API Simulator styles, code viewer, SVG tree, console
│   └── responsive.css      # Mobile and touch breakpoints
├── js/
│   ├── shell.js            # Global view switcher, theme toggle, responsive table helper
│   ├── cpu-engine.js       # CPU scheduling engine (FCFS, SJF, STCF, RR, MLFQ) & presets
│   ├── cpu-ui.js           # CPU scheduling DOM rendering, playback, Gantt chart, workload editor
│   ├── proc-examples.js    # 11 built-in C example programs
│   ├── proc-engine.js      # C subset lexer, parser, bytecode VM, and process scheduler
│   └── proc-ui.js          # Process API DOM rendering, SVG tree, and state-space explorer
├── tests/
│   ├── cpu-engine.test.js  # CPU scheduling algorithm unit tests
│   ├── proc-engine.test.js # C compiler, VM, fork/wait/exec/exit, and buffering tests
│   └── dom-smoke.test.js   # HTML/CSS/JS asset and example compilation smoke tests
└── README.md               # Project documentation
```

---

## Running Tests

Requires Node.js (tested with v24+):

```bash
node --test tests/*.test.js
```

---

## Author

Made by **Junaed** — [junaedkhandakar.com](https://junaedkhandakar.com)
