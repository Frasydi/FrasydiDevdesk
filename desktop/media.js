const { execFile, spawn } = require('child_process');
const path = require('path');

const NONE = { none: true };
let winProc = null, winBuf = '', winWait = [];

function winSend(cmd) {
  return new Promise((resolve) => {
    if (!winProc) {
      winProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'media-win.ps1')], { windowsHide: true });
      winProc.stdout.setEncoding('utf8');
      winProc.stdout.on('data', (d) => {
        winBuf += d; let i;
        while ((i = winBuf.indexOf('\n')) >= 0) { const line = winBuf.slice(0, i).trim(); winBuf = winBuf.slice(i + 1); const w = winWait.shift(); if (w) w(line); }
      });
      winProc.on('exit', () => { winProc = null; winBuf = ''; winWait.splice(0).forEach((w) => w('')); });
      winProc.on('error', () => { winProc = null; });
    }
    const t = setTimeout(() => { const k = winWait.indexOf(done); if (k >= 0) winWait.splice(k, 1); resolve(''); }, 6000);
    const done = (line) => { clearTimeout(t); resolve(line); };
    winWait.push(done);
    winProc.stdin.write(cmd + '\n');
  });
}

const run = (file, args) => new Promise((resolve) => execFile(file, args, { timeout: 4000, encoding: 'utf8' }, (err, out) => resolve(err ? null : String(out).replace(/\r?\n$/, ''))));

const MAC_STATE = `if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    set t to current track
    return (name of t) & tab & (artist of t) & tab & (album of t) & tab & ((duration of t) as integer) & tab & (round ((player position) * 10)) & tab & (player state as text)
  end tell
end if
return ""`;

async function state() {
  try {
    if (process.platform === 'win32') {
      const line = await winSend('state');
      return line ? JSON.parse(line) : NONE;
    }
    if (process.platform === 'darwin') {
      const out = await run('osascript', ['-e', MAC_STATE]);
      if (!out) return NONE;
      const [title, artist, album, durMs, pos10, st] = out.split('\t');
      const dur = Number(durMs); // ms di Spotify lama, detik di sebagian versi
      return { title, artist, album, dur: dur > 10000 ? dur / 1000 : dur, pos: Number(pos10) / 10, playing: st.trim() === 'playing' };
    }
    const fmt = '{{title}}\t{{artist}}\t{{album}}\t{{mpris:length}}\t{{position}}\t{{status}}';
    let out = await run('playerctl', ['-p', 'spotify', 'metadata', '--format', fmt]);
    if (!out) out = await run('playerctl', ['metadata', '--format', fmt]);
    if (!out) return NONE;
    const [title, artist, album, len, pos, st] = out.split('\t');
    return { title, artist, album, dur: Number(len) / 1e6, pos: Number(pos) / 1e6, playing: st.trim() === 'Playing' };
  } catch { return NONE; }
}

async function command(c) {
  const sk = /^seek (\d+(?:\.\d+)?)$/.exec(c);
  if (sk) {
    if (process.platform === 'win32') return (await winSend(c)) === 'ok';
    if (process.platform === 'darwin') return (await run('osascript', ['-e', `tell application "Spotify" to set player position to ${Number(sk[1])}`])) !== null;
    return (await run('playerctl', ['-p', 'spotify', 'position', sk[1]])) !== null || (await run('playerctl', ['position', sk[1]])) !== null;
  }
  if (c === 'toggle') {
    if (process.platform === 'win32') return (await winSend(c)) === 'ok';
    if (process.platform === 'darwin') return (await run('osascript', ['-e', 'tell application "Spotify" to playpause'])) !== null;
    return (await run('playerctl', ['-p', 'spotify', 'play-pause'])) !== null || (await run('playerctl', ['play-pause'])) !== null;
  }
  if (c !== 'next' && c !== 'prev') return false;
  if (process.platform === 'win32') return (await winSend(c)) === 'ok';
  if (process.platform === 'darwin') return (await run('osascript', ['-e', `tell application "Spotify" to ${c === 'next' ? 'next track' : 'previous track'}`])) !== null;
  return (await run('playerctl', ['-p', 'spotify', c === 'next' ? 'next' : 'previous'])) !== null || (await run('playerctl', [c === 'next' ? 'next' : 'previous'])) !== null;
}

function stop() { try { winProc && winProc.kill(); } catch {} winProc = null; }

/* ---------- lirik (LRCLIB, tanpa API key) ---------- */
const cache = new Map();
const clean = (s) => String(s || '').replace(/\s*[\(\[].*?[\)\]]/g, '').replace(/\s+-\s+(remaster|live|mono|stereo|single|radio|version).*$/i, '').trim();

function parseLrc(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!tags.length) continue;
    const line = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of tags) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text: line });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function lyrics(net, q) {
  const key = [q.title, q.artist, q.dur | 0].join('|');
  if (cache.has(key)) return cache.get(key);
  const get = async (url) => {
    try { const r = await net.fetch(url, { headers: { 'User-Agent': 'FrasydiDesk/1.0' } }); return r.ok ? await r.json() : null; } catch { return null; }
  };
  const base = 'https://lrclib.net/api/';
  const qs = (o) => new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([, v]) => v))).toString();
  let hit = await get(base + 'get?' + qs({ track_name: q.title, artist_name: q.artist, album_name: q.album, duration: Math.round(q.dur) }));
  if (!hit) {
    const list = await get(base + 'search?' + qs({ track_name: clean(q.title), artist_name: q.artist }));
    if (Array.isArray(list) && list.length) hit = list.find((x) => x.syncedLyrics && Math.abs((x.duration || 0) - q.dur) < 6) || list.find((x) => x.syncedLyrics) || list[0];
  }
  let res = { state: 'none' };
  if (hit && (hit.syncedLyrics || hit.plainLyrics)) {
    const synced = hit.syncedLyrics ? parseLrc(hit.syncedLyrics) : null;
    res = { state: 'ok', synced: synced && synced.length ? synced : null, plain: hit.plainLyrics ? hit.plainLyrics.split(/\r?\n/) : null };
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, res);
  return res;
}

module.exports = { state, command, lyrics, stop };
