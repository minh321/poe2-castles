// Builds the static site into dist/. The capture log is carried over from the currently published data.json.
const fs = require('fs');
const { fetchCastles, changes } = require('./castles');

const SITE = process.env.SITE_URL?.replace(/\/+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function retry(fn) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) { if (i === 3) throw e; await sleep(i * 5000); }
  }
}

async function published() {
  if (!SITE) return null;
  const res = await fetch(SITE + '/data.json?t=' + Date.now(), { signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null; // first deploy
  if (!res.ok) throw new Error('Published data answered HTTP ' + res.status);
  return res.json();
}

function skip(why) {
  // Leave the live site as it is rather than publish without data or lose the log
  console.log('::warning::Not publishing: ' + why);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'skip=true\n');
}

(async () => {
  let prev, body;
  try { [prev, body] = await Promise.all([retry(published), retry(fetchCastles)]); }
  catch (e) { return skip(e.message); }
  const found = prev?.castles ? changes(prev.castles, body.data) : [];
  const events = [...found, ...(prev?.events || [])].slice(0, 500);
  fs.rmSync('dist', { recursive: true, force: true });
  fs.mkdirSync('dist');
  fs.cpSync('icons', 'dist/icons', { recursive: true });
  fs.copyFileSync('index.html', 'dist/index.html');
  fs.writeFileSync('dist/data.json', JSON.stringify({ castles: body.data, last_update: body.meta?.last_update, error: null, events }));
  console.log(body.data.length + ' castles, ' + found.length + ' new changes, ' + events.length + ' in the log');
})();
