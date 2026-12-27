// Local viewer for the PoE2 castle API. No dependencies: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

const { fetchCastles, changes } = require('./castles');

const PORT = Number(process.env.PORT) || 5178;
const POLL_MS = 60_000;
const HISTORY = path.join(__dirname, 'history.json');
const MAX_HISTORY = 2000;

let latest = null, error = null;
// { snapshot, events }: the last seen owners are kept so changes made while the server was off are found too
let store = { snapshot: null, events: [] };
try { store = JSON.parse(fs.readFileSync(HISTORY, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') { console.error('history.json is unreadable, moved to history.bad.json'); fs.renameSync(HISTORY, path.join(__dirname, 'history.bad.json')); } }

async function refresh() {
  try {
    const body = await fetchCastles();
    record(body.data);
    latest = body;
    error = null;
  } catch (e) {
    error = e.message;
    console.error(new Date().toISOString(), error);
  }
}

function record(castles) {
  const now = {};
  for (const c of castles) now[c.index] = { faction: c.faction, account: c.account, captured: c.captured };
  if (store.snapshot) {
    const before = Object.entries(store.snapshot).map(([index, c]) => ({ index: Number(index), ...c }));
    store.events = [...changes(before, castles), ...store.events].slice(0, MAX_HISTORY);
  }
  if (JSON.stringify(store.snapshot) !== JSON.stringify(now)) {
    store.snapshot = now;
    fs.writeFileSync(HISTORY, JSON.stringify(store));
  }
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/data.json') {
    res.writeHead(latest ? 200 : 502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ castles: latest?.data, last_update: latest?.meta?.last_update, error, events: store.events }));
  }
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  const icon = /^\/icons\/(ezomyte|maraketh|karui|ruins)\.svg$/.exec(url);
  if (icon) {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
    return res.end(fs.readFileSync(path.join(__dirname, 'icons', icon[1] + '.svg')));
  }
  res.writeHead(404).end('Not found');
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is in use. Is it already running? Otherwise set PORT to another number.' : e);
  process.exit(1);
}).listen(PORT, '127.0.0.1', async () => {
  console.log('Castle map: http://localhost:' + PORT);
  await refresh();
  setInterval(refresh, POLL_MS);
});
