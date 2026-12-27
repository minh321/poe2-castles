// Shared by the local server and the GitHub Pages build.
const API = 'https://web.poecdn.com/api/endgame-castles/Conquerors%20of%20Wraeclast';

async function fetchCastles() {
  const res = await fetch(API, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error('API answered HTTP ' + res.status);
  const body = await res.json();
  if (!Array.isArray(body.data) || !body.data.length) throw new Error('API answered in an unexpected format');
  return body;
}

// Ownership changes between two castle lists, newest first
function changes(before, after) {
  const old = new Map(before.map(c => [c.index, c]));
  return after.filter(c => {
    const o = old.get(c.index);
    return o && (o.faction !== c.faction || o.account !== c.account || o.captured !== c.captured);
  }).map(c => {
    const o = old.get(c.index);
    return { index: c.index, at: c.captured, from: { faction: o.faction, account: o.account }, to: { faction: c.faction, account: c.account } };
  }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

module.exports = { fetchCastles, changes };
