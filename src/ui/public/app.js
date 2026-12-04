const state = { history: [], path: null, scrubIndex: -1 };

const $ = id => document.getElementById(id);

async function refresh() {
  const res = await fetch('/api/state');
  const data = await res.json();
  state.history = data.history;
  state.path = data.state;
  state.doors = data.doors || [];
  render();
}

function render() {
  renderPath();
  renderStream();
  renderTimeline();
}

function renderPath() {
  const p = state.path;
  if (!p) return;
  const map = $('path-map');
  map.innerHTML = '';
  p.nodes.forEach((n, i) => {
    const el = document.createElement('div');
    el.className = 'node' + (i === p.currentIndex ? ' current' : i < p.currentIndex ? ' done' : '');
    el.textContent = n;
    map.appendChild(el);
    if (i < p.nodes.length - 1) {
      const a = document.createElement('div');
      a.className = 'arrow'; a.textContent = '→';
      map.appendChild(a);
    }
  });
  const doors = $('doors');
  doors.innerHTML = '';
  for (const d of (state.doors || [])) {
    const el = document.createElement('div');
    const revealed = p.revealedDoors.includes(d.id);
    el.className = 'door' + (revealed ? ' revealed' : '');
    el.textContent = `${revealed ? '🔓' : '🔒'} ${d.label || d.id} (${d.nodeId})`;
    doors.appendChild(el);
  }
}

function renderStream() {
  const s = $('stream');
  s.innerHTML = '';
  for (const l of state.history.slice(-200)) {
    const el = document.createElement('div');
    el.className = 'line' + (l.matches.length ? ' matched' : '');
    const t = new Date(l.event.timestamp).toLocaleTimeString();
    el.innerHTML = `<div class="meta">#${l.lineNumber} ${t} [${l.event.source}/${l.event.level}]</div><div>${escapeHtml(l.event.message)}</div>`;
    if (l.matches.length) {
      const m = document.createElement('div');
      m.className = 'match';
      m.textContent = l.matches.map(x => `${x.kind}:${x.ruleId}`).join('  ');
      el.appendChild(m);
    }
    s.appendChild(el);
  }
  s.scrollTop = s.scrollHeight;
}

function renderTimeline() {
  const p = state.path;
  const scrub = $('scrub');
  const n = state.history.length;
  scrub.max = Math.max(0, n - 1);
  if (state.scrubIndex < 0 || state.scrubIndex >= n) state.scrubIndex = n - 1;
  scrub.value = state.scrubIndex;
  const info = $('timeline-info');
  if (n === 0) { info.textContent = 'No lines yet.'; }
  else {
    const l = state.history[state.scrubIndex];
    info.textContent = `Line #${l.lineNumber}: ${l.event.message}`;
  }
  const r = $('reroutes');
  r.innerHTML = '';
  if (p) for (const d of p.reroutes) {
    const el = document.createElement('div');
    el.className = 'reroute';
    el.textContent = `${d.fromNode} → ${d.toNode} (${d.reason})`;
    r.appendChild(el);
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

$('feed-form').addEventListener('submit', async e => {
  e.preventDefault();
  const raw = $('feed-input').value.trim();
  if (!raw) return;
  $('feed-input').value = '';
  await fetch('/api/feed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }) });
  await refresh();
});

$('reset').addEventListener('click', async () => {
  await fetch('/api/reset', { method: 'POST' });
  state.scrubIndex = -1;
  await refresh();
});

$('scrub').addEventListener('input', e => {
  state.scrubIndex = Number(e.target.value);
  renderTimeline();
});

// SSE live stream
const es = new EventSource('/api/stream');
es.onmessage = () => refresh();

// load doors from state (server doesn't expose doors; derive from rules)
fetch('/api/state').then(r => r.json()).then(d => {
  // doors come from server default; we render from path state only
  state.history = d.history; state.path = d.state; state.doors = d.doors || []; render();
});
