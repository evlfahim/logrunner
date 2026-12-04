# LogRunner

**A browser-based runner where the console log stream is the mechanic: every log line reveals a hidden door, reroutes the path, or triggers a checkpoint — so reading logs becomes the gameplay.**

![Desktop](docs/screenshots/desktop.png)

![Mobile](docs/screenshots/mobile.png)

## Why LogRunner is better

| Tool | Logs | Game loop |
| --- | --- | --- |
| Generic runners | pass/fail only | none |
| mcp-test-runner | collected, passive | none |
| async-link-runner | outcomes after the fact | none |
| browser-task-runner-mcp | batched with review gates | review gates, not a game |
| **LogRunner** | **live, interactive** | **doors, reroutes, checkpoints** |

Every log line is a game decision: a `door` match reveals a hidden door, a `redirect` match reroutes the runner, a `ready` match records a checkpoint.

## Features

- Live log stream from a headless or real browser tab (console, network, errors) via Playwright
- Log-to-event mapping: patterns (`door`, `error`, `redirect`, …) trigger doors, reroutes, or checkpoints
- Path rerouting: the runner's route changes based on what the logs reveal
- Door/checkpoint system: hidden doors appear only when the right log line is seen
- Dry-run mode: replay a recorded JSONL log file without touching the browser
- Structured JSONL audit log of every door reveal and reroute
- Replay/timeline view: scrub the run and see which log line opened which door
- Plugin-ready core: the engine is a pure TypeScript module with no DOM dependency

## Install

```bash
npm install
npx playwright install chromium   # only for live capture
```

Requires Node.js 20+.

## Run

```bash
npm test                 # unit tests (vitest)
npm run build            # compile TypeScript to dist/
npm run ui               # web UI at http://localhost:4173 (override with PORT=<port>)
npm run dry-run -- <log.jsonl> --rules rules.json --nodes a,b,c --doors door1:b
npm run audit -- <log.jsonl> --rules rules.json --nodes a,b,c --doors door1:b --out audit.jsonl
```

`--nodes` is optional in both CLIs. Without it, the path machine is skipped and the summary reports `current node: (none)`; door/checkpoint/reroute entries are still produced from rule matches.

The web UI serves the live stream panel, path/door map, reroute controls, and a timeline scrubber. Feed lines via the input box or `POST /api/feed`; SSE at `/api/stream` pushes new lines to the browser.

### API: POST /api/feed

Body shape: `{"raw": "<log line>"}` — the field is literally `raw`.

```bash
curl -X POST http://localhost:4173/api/feed \
  -H 'Content-Type: application/json' \
  -d '{"raw": "door opened"}'
```

A missing or empty `raw` returns `400 {"error":"raw required"}`. Other endpoints: `GET /api/state`, `GET /api/timeline?index=N`, `GET /api/audit/jsonl`, `GET /api/stream` (SSE), `POST /api/reset`.

### Example rules file (`rules.json`)

```json
[
  { "id": "door-lobby", "kind": "door", "pattern": "door", "target": "door-lobby" },
  { "id": "reroute-error", "kind": "reroute", "pattern": "redirect", "target": "hall" },
  { "id": "checkpoint-ready", "kind": "checkpoint", "pattern": "ready", "target": "cp-ready" }
]
```

Rules match against the parsed log message (substring by default, or `"regex": true` for a regex). Door rules reveal a door whose id matches `target`; reroute rules move the runner to the node named by `target`; checkpoint rules record a checkpoint.

## How the engine works

```
raw log line
   │
   ▼
parseLogLine()  ──►  LogEvent { source, level, message, timestamp }
   │
   ▼
matchRules()    ──►  RuleMatch[] { ruleId, kind, target, matchedText }
   │
   ▼
PathMachine     ──►  reveals doors / records checkpoints / reroutes the path
```

- `src/engine/log-event.ts` — parse raw text or JSON into a normalized `LogEvent`
- `src/engine/rules.ts` — substring/regex rule matcher
- `src/engine/path.ts` — `PathMachine`: current path, revealed doors, checkpoints, reroutes
- `src/capture/browser-capture.ts` — Playwright hook streaming console/network/error logs into the engine
- `src/dry-run/replay.ts` — replay a recorded JSONL file without a browser
- `src/audit/audit.ts` — JSONL audit log of reveals and reroutes + summary
- `src/ui/` — framework-free `Session` wrapper, tiny Node HTTP server, and plain HTML/CSS/JS frontend

## Tests

```bash
npm test
```

Vitest suite covering the engine, path machine, rules, timeline, audit, dry-run, browser capture, and a headless-Chromium frontend smoke test.

## Wrapping the engine as a plugin

The core engine (`src/engine`) has no DOM or Node dependency — it is a pure TypeScript module. Expose the same `feed`/`replay` interface from any host:

```ts
import { parseLogLine, matchRules, PathMachine } from 'logrunner/engine';

const machine = new PathMachine(['start', 'lobby', 'vault', 'exit'], [{ id: 'door-lobby', nodeId: 'lobby' }]);

function feed(raw: string) {
  const event = parseLogLine(raw);
  const matches = matchRules(event, rules);
  if (matches.length) machine.applyMatches(matches, event.timestamp);
  return { event, matches, state: machine.state };
}
```

- **Browser extension**: bundle `src/engine` (or the built `dist/engine`) into the extension; feed `console.log` / `fetch` events from the page into `feed()` and render the path/door state in the popup.
- **MCP server**: expose `feed(raw)` and `replay(file)` as tools — e.g. `logrunner.feed` (one line in, events out) and `logrunner.replay` (JSONL file in, audit summary out). The `Session` class in `src/ui/session.ts` is a ready-made wrapper with history, timeline, and audit support.
- **CLI**: `npm run dry-run` and `npm run audit` are thin wrappers over the same engine.

## Project layout

```
src/
  engine/    # pure TypeScript core (no DOM)
  capture/   # Playwright browser capture
  dry-run/   # JSONL replay
  audit/     # JSONL audit log + summary
  cli/       # dry-run / audit CLIs
  ui/        # Session, HTTP server, plain frontend
test/        # vitest unit tests
```

## License

MIT
