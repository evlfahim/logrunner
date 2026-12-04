# Changelog

## [0.1.0] - 2026-12-04

Initial release.

### Features
- Pure TypeScript engine: log-event parser, substring/regex rule matcher, path state machine (doors, checkpoints, reroutes)
- Live browser capture via Playwright (console, network, errors)
- Dry-run mode: replay a recorded JSONL log file without a browser
- Web UI: live log stream panel, path/door map, reroute controls, timeline scrubber (SSE-driven)
- JSONL audit log of every door reveal and reroute, plus a summary report
- CLIs: `dry-run` and `audit` (both tolerate missing `--nodes`)
- Friendly CLI/server error handling (missing files, invalid JSON, EADDRINUSE)
- Frontend smoke test (headless Chromium) covering SSE rendering and timeline scrubber
