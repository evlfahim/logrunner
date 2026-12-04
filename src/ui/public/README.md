# LogRunner frontend

Plain HTML/CSS/JS (no framework) served by `src/ui/server.ts`.

## Feeding lines

The feed form posts to `POST /api/feed` with a JSON body of shape `{"raw": "<log line>"}` — the field is literally `raw`. Example:

```js
await fetch('/api/feed', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ raw: 'door opened' }),
});
```

A missing/empty `raw` returns `400 {"error":"raw required"}`.

## Endpoints used by the UI

- `POST /api/feed` — `{"raw": "..."}` → new line
- `GET /api/state` — current path/doors/checkpoints/reroutes
- `GET /api/timeline?index=N` — state at scrub index N
- `GET /api/stream` — SSE stream of new lines (pushes updates to the browser)
- `POST /api/reset` — reset the session
- `GET /api/audit/jsonl` — JSONL audit entries

The UI runs on `http://localhost:4173` by default (override with `PORT=<port>`).
