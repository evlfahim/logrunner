# LogRunner

A browser-based runner game/tool where the console log stream is the mechanic: each log line reveals a hidden door, reroutes the path, or triggers a checkpoint — so reading logs becomes the gameplay.

## Why it is better than generic runners

- Generic runners only report pass/fail — LogRunner turns every log line into a game decision.
- mcp-test-runner / async-link-runner collect logs passively — LogRunner streams them live and lets them change the run.
- browser-task-runner-mcp batches with review gates — LogRunner adds a game loop where logs unlock doors and reroute the path.

## Features

- Live log stream from a headless or real browser tab (console, network, errors) via Playwright
- Log-to-event mapping: patterns in logs (`door`, `error`, `redirect`, …) trigger doors, reroutes, or checkpoints
- Path rerouting: the runner's route changes based on what the logs reveal
- Door/checkpoint system: hidden doors appear in the path only when the right log line is seen
- Dry-run mode: replay a recorded JSONL log file without touching the browser
- Structured JSONL audit log of every door reveal and reroute
- Replay/timeline view: scrub the run and see which log line opened which door
- Plugin-ready core: the engine is a pure TypeScript module with no DOM dependency

## Requirements

- Node.js 20+
- Chromium (Playwright) — only needed for live browser capture

## Install

```bash
npm install
npx playwright install chromium   # only for live capture
```

## Run locally

```bash
npm test                 # run the unit test suite (vitest)
npm run build            # compile TypeScript to dist/
npm run ui               # start the web UI (http://localhost:4173, override with PORT=<port>)
npm run dry-run -- <log.jsonl> --rules rules.json --nodes a,b,c --doors door1:b
npm run audit -- <log.jsonl> --rules rules.json --nodes a,b,c --doors door1:b --out audit.jsonl
```

`--nodes` is optional in both CLIs. Without it, the path machine is skipped and the summary reports `current node: (none)`; door/checkpoint/reroute entries are still produced from rule matches. `--doors` entries reference node ids, so pass `--nodes` too if you want door/reroute state to resolve against the path.

The web UI serves the live stream panel, path/door map, reroute controls, and a timeline scrubber. Feed lines via the input box or `POST /api/feed`; SSE at `/api/stream` pushes new lines to the browser.

### API: POST /api/feed

The endpoint expects a JSON body of the shape `{"raw": "<log line>"}` — the field is literally `raw` (not `line` or `message`). Example:

```bash
curl -X POST http://localhost:4173/api/feed \
  -H 'Content-Type: application/json' \
  -d '{"raw": "door opened"}'
```

A missing or empty `raw` field returns `400 {"error":"raw required"}`. Other endpoints: `GET /api/state`, `GET /api/timeline?index=N`, `GET /api/audit/jsonl`, `GET /api/stream` (SSE), `POST /api/reset`.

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
