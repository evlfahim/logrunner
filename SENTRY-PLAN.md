# LogRunner

> LogRunner is a browser-based runner game/tool where the console log stream is the mechanic: each log line reveals a hidden door, reroutes the path, or triggers an event, so reading logs becomes the gameplay.

Task: LogRunner: browser runner where logs reveal hidden doors and reroute the path; better than generic runners by making logs the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Generic runners that only report pass/fail — LogRunner turns every log line into a game decision
- mcp-test-runner: logs are collected but passive — LogRunner makes logs interactive and path-rerouting
- async-link-runner: logs outcomes after the fact — LogRunner streams logs live and lets them change the run
- browser-task-runner-mcp: batches with review gates — LogRunner adds a game loop where logs unlock doors and reroute the path

## Features
- Live log stream from a headless or real browser tab (console, network, errors)
- Log-to-event mapping: patterns in logs (e.g. 'door', 'error', 'redirect') trigger doors, reroutes, or checkpoints
- Path rerouting: the runner's route through a site/flow changes based on what the logs reveal
- Door/checkpoint system: hidden doors appear in the path only when the right log line is seen
- Dry-run mode: replay a recorded log file without touching the browser
- Structured JSONL audit log of every door reveal and reroute
- Replay/timeline view: scrub through the run and see which log line opened which door
- Plugin-ready core: engine is a pure TypeScript module with no DOM dependency

## Stack
TypeScript + Node (core engine), plain web UI (no framework) served by a tiny local server, Playwright for browser capture

## Becoming a plugin
Core engine (log parser, door/reroute rules, path state machine) is a framework-free TypeScript module with a clean API (feed(logLine) -> events); wrap it as a browser extension or MCP server by exposing the same feed/replay interface — the UI is a thin shell over the engine

## Steps
- [x] 1. Scaffold the project: npm init, tsconfig, vitest, and a src/engine + src/ui layout
- [x] 2. Write the core engine: LogEvent parser and Door/Reroute rule matcher with unit tests
- [x] 3. Implement the path state machine: current path, doors revealed, reroute decisions, with tests
- [x] 4. Add the browser capture layer: Playwright hook that streams console/network logs into the engine
- [x] 5. Build the dry-run mode: replay a recorded JSONL log file through the engine without a browser
- [x] 6. Build the web UI: live log stream panel, path/door map, and reroute controls
- [x] 7. Add the timeline/replay view: scrub the run and see which log line opened which door
- [x] 8. Add the JSONL audit log of reveals and reroutes, plus a summary report command
- [x] 9. Write the README with how to run it locally and how to wrap the engine as a plugin (extension/MCP)
- [x] 10. Fix README port (4173) and document /api/feed body shape ({"raw": "..."}) in README and frontend docs
- [x] 11. Add friendly error handling for missing log/rules files and EADDRINUSE in server and CLIs
- [x] 12. Make --nodes handling consistent between dry-run and audit CLIs (or document the difference)
- [ ] 13. Exercise the frontend JS (SSE rendering, timeline scrubber) in a smoke test
