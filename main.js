const { app, BrowserWindow, ipcMain, dialog, Menu, shell, net } = require('electron');
const nfetch = (u, o) => (net && net.fetch ? net.fetch(u, o) : fetch(u, o));
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pathToFileURL } = require('url');

const VEXT = ['.mkv', '.mp4', '.m4v', '.avi', '.mov', '.webm', '.ogv', '.wmv', '.mpg', '.mpeg', '.ts', '.m2ts'];
const IEXT = ['.jpg', '.jpeg', '.png', '.webp'];
let win, cfg = { mediaRoot: '', player: 'auto', muted: false };
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
const userSeriesDir = () => path.join(app.getPath('userData'), 'reihen');

function loadCfg() {
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) }; } catch {}
  if (!cfg.mediaRoot) cfg.mediaRoot = path.join(app.getPath('videos'), 'Filmothek');
}
function saveCfg() { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 2)); }

// Datei finden: exakter Pfad, sonst gleicher Name mit anderer Videoendung (phoenix.mkv ↔ phoenix.mp4)
function findFile(rel) {
  if (!rel) return null;
  const p = path.resolve(cfg.mediaRoot, rel);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  const dir = path.dirname(p), base = path.basename(p, path.extname(p)).toLowerCase();
  try {
    for (const f of fs.readdirSync(dir)) {
      const e = path.extname(f).toLowerCase();
      if (VEXT.includes(e) && path.basename(f, path.extname(f)).toLowerCase() === base) return path.join(dir, f);
    }
  } catch {}
  return null;
}
function findImage(rel, video) {
  const cands = [];
  if (rel) cands.push(path.resolve(cfg.mediaRoot, rel));
  if (video) { const b = video.slice(0, -path.extname(video).length); IEXT.forEach((e) => cands.push(b + e)); }
  const hit = cands.find((c) => fs.existsSync(c));
  return hit ? pathToFileURL(hit).href : null;
}
function findSubtitle(file) {
  if (!file) return null;
  const d = path.dirname(file), n = path.basename(file, path.extname(file));
  let c = [];
  try { c = fs.readdirSync(d).filter((f) => f.startsWith(n + '.') && /\.(vtt|srt)$/i.test(f)).sort((a, b) => a.length - b.length); } catch {}
  return c[0] ? path.join(d, c[0]) : null;
}

function loadLib() {
  const byId = new Map();
  for (const dir of [path.join(__dirname, 'reihen'), userSeriesDir()]) {
    let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.json') || f.startsWith('_')) continue;
      try { const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (s.id) s.eigen = dir === userSeriesDir(); byId.set(s.id, s); }
      catch (e) { console.error('Reihe unlesbar:', f, e.message); }
    }
  }
  const lib = [...byId.values()].sort((a, b) => (a.reihenfolge ?? 99) - (b.reihenfolge ?? 99) || a.titel.localeCompare(b.titel));
  for (const s of lib) {
    s.farbe = s.farbe || '#4a5d73'; s.modus = s.modus || 'dust';
    s.coverUrl = findImage(s.cover, null);
    for (const g of s.gruppen || []) for (const f of g.filme || []) {
      const p = findFile(f.datei);
      f.vorhanden = !!p; f.url = p ? pathToFileURL(p).href : null; f.pfad = p;
      f.untertitelVorhanden = !!findSubtitle(p);
      f.erwartet = path.join(cfg.mediaRoot, f.datei || '');
      f.posterUrl = findImage(f.poster, p);
    }
  }
  return lib;
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1360, height: 840, minWidth: 900, minHeight: 600, backgroundColor: '#15171c', title: 'Filmothek', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (process.env.FILMOTHEK_SHOT) shotHook();
}

// Nur für automatische Tests (Screenshots); im Normalbetrieb ohne Wirkung.
function shotHook() {
  const base = process.env.FILMOTHEK_SHOT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  win.webContents.on('did-finish-load', async () => {
    const shots = [['home', ''], ['series', "__nav('series','petzold')"], ['film', "__nav('film','petzold','phoenix')"],
      ['all', "__nav('all')"], ['player', "__play('petzold','phoenix')"]];
    for (const [n, js] of shots) {
      if (js) await win.webContents.executeJavaScript(js);
      await wait(1800);
      fs.writeFileSync(`${base}-${n}.png`, (await win.webContents.capturePage()).toPNG());
    }
    app.quit();
  });
}

const safeId = (id) => String(id).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60) || 'reihe';
ipcMain.handle('saveSeries', (_, s) => { fs.mkdirSync(userSeriesDir(), { recursive: true }); s.id = safeId(s.id); fs.writeFileSync(path.join(userSeriesDir(), s.id + '.json'), JSON.stringify(s, null, 2)); return s.id; });
ipcMain.handle('deleteSeries', (_, id) => { try { fs.unlinkSync(path.join(userSeriesDir(), safeId(id) + '.json')); } catch {} return true; });
ipcMain.handle('pickFiles', async (_, kind) => {
  const vid = kind === 'video';
  const r = await dialog.showOpenDialog(win, { title: vid ? 'Videodateien wählen' : 'Bild wählen', defaultPath: cfg.mediaRoot, properties: vid ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: [vid ? { name: 'Videos', extensions: VEXT.map((e) => e.slice(1)) } : { name: 'Bilder', extensions: IEXT.map((e) => e.slice(1)) }] });
  if (r.canceled) return [];
  return r.filePaths.map((p) => { const rel = path.relative(cfg.mediaRoot, p); return rel.startsWith('..') || path.isAbsolute(rel) ? p : rel; });
});
ipcMain.handle('lib', () => loadLib());
ipcMain.handle('cfg', () => cfg);
ipcMain.handle('setcfg', (_, p) => { cfg = { ...cfg, ...p }; saveCfg(); return cfg; });
ipcMain.handle('pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Ordner mit deinen Filmen wählen', properties: ['openDirectory'], defaultPath: cfg.mediaRoot });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('fullscreen', (_, on) => { win.setFullScreen(on === undefined ? !win.isFullScreen() : !!on); return win.isFullScreen(); });
ipcMain.handle('openUserSeries', () => { fs.mkdirSync(userSeriesDir(), { recursive: true }); return shell.openPath(userSeriesDir()); });
ipcMain.handle('playExternal', (_, file) => {
  const players = [['mpv', ['--fs', '--force-window=immediate', file]], ['vlc', ['--fullscreen', '--play-and-exit', file]],
    ['celluloid', [file]], ['totem', ['--fullscreen', file]], ['xdg-open', [file]]];
  for (const [bin, args] of players) {
    if (cp.spawnSync('which', [bin]).status !== 0) continue;
    cp.spawn(bin, args, { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, player: bin };
  }
  return { ok: false };
});


/* ---- Ordner überwachen ---- */
const walk = (d, depth = 0, out = []) => {
  let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return out; }
  for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory() && depth < 3) walk(p, depth + 1, out); else if (e.isFile() && VEXT.includes(path.extname(e.name).toLowerCase())) out.push(p); }
  return out;
};
ipcMain.handle('scan', () => {
  const known = new Set(); for (const s of loadLib()) for (const g of s.gruppen || []) for (const f of g.filme || []) if (f.pfad) known.add(f.pfad);
  return walk(cfg.mediaRoot).filter((p) => !known.has(p)).map((p) => path.relative(cfg.mediaRoot, p));
});

/* ---- Reihen teilen ---- */
const unsafe = (p) => p && (path.isAbsolute(p) || p.split(/[\\/]/).includes('..'));
const rel = (p) => (unsafe(p) ? path.basename(p) : p);
ipcMain.handle('exportSeries', async (_, id) => {
  const s = loadLib().find((x) => x.id === id); if (!s) return false;
  const o = { filmothek: 1, id: s.id, reihenfolge: s.reihenfolge, titel: s.titel, untertitel: s.untertitel, beschreibung: s.beschreibung, farbe: s.farbe, modus: s.modus, cover: rel(s.cover),
    gruppen: (s.gruppen || []).map((g) => ({ titel: g.titel, filme: (g.filme || []).map((f) => ({ id: f.id, titel: f.titel, jahr: f.jahr, besetzung: f.besetzung, beschreibung: f.beschreibung, datei: rel(f.datei), poster: rel(f.poster), farbe: f.farbe, modus: f.modus })) })) };
  const r = await dialog.showSaveDialog(win, { defaultPath: s.id + '.reihe.json', filters: [{ name: 'Filmothek-Reihe', extensions: ['json'] }] });
  if (r.canceled) return false; fs.writeFileSync(r.filePath, JSON.stringify(o, null, 2)); return true;
});
ipcMain.handle('importSeries', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Filmothek-Reihe', extensions: ['json'] }] });
  if (r.canceled) return null;
  try {
    const s = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); if (!s.id || !s.titel || !Array.isArray(s.gruppen)) throw 0;
    s.id = safeId(s.id); s.cover = rel(s.cover);
    for (const g of s.gruppen) for (const f of g.filme || []) { f.datei = rel(f.datei); f.poster = rel(f.poster); }
    fs.mkdirSync(userSeriesDir(), { recursive: true }); fs.writeFileSync(path.join(userSeriesDir(), s.id + '.json'), JSON.stringify(s, null, 2)); return s.id;
  } catch { return { error: true }; }
});

/* ---- Filmdaten (TMDB) ---- */
ipcMain.handle('tmdb', async (_, { q, year }) => {
  const key = cfg.tmdbKey; if (!key) return { error: 'key' };
  const bearer = key.startsWith('eyJ'), H = bearer ? { headers: { Authorization: 'Bearer ' + key } } : {}, K = bearer ? '' : '&api_key=' + encodeURIComponent(key);
  try {
    const j = async (u) => { const r = await nfetch('https://api.themoviedb.org/3' + u + K, H); if (!r.ok) throw new Error(r.status); return r.json(); };
    const s = await j('/search/movie?language=de-DE&query=' + encodeURIComponent(q) + (year ? '&year=' + encodeURIComponent(year) : ''));
    const m = s.results && s.results[0]; if (!m) return { error: 'none' };
    const c = await j('/movie/' + m.id + '/credits?language=de-DE');
    let poster = null;
    if (m.poster_path) { const r = await nfetch('https://image.tmdb.org/t/p/w500' + m.poster_path); const dir = path.join(app.getPath('userData'), 'posters'); fs.mkdirSync(dir, { recursive: true }); poster = path.join(dir, m.id + '.jpg'); fs.writeFileSync(poster, Buffer.from(await r.arrayBuffer())); }
    return { jahr: (m.release_date || '').slice(0, 4), beschreibung: m.overview, besetzung: (c.cast || []).slice(0, 3).map((x) => x.name).join(', '), poster };
  } catch { return { error: 'net' }; }
});

/* ---- Untertitel ---- */
const toVtt = (t) => (/^\uFEFF?WEBVTT/.test(t) ? t : 'WEBVTT\n\n' + t.replace(/\r/g, '').replace(/(\d+:\d+:\d+),(\d+)/g, '$1.$2'));
ipcMain.handle('subs', (_, file) => { const subtitle = findSubtitle(file); return subtitle ? toVtt(fs.readFileSync(subtitle, 'utf8')) : null; });
const hasWhisper = () => cp.spawnSync('which', ['whisper']).status === 0;
ipcMain.handle('hasWhisper', hasWhisper);
const subJobs = new Map();
const signalSubJob = (job, signal) => {
  const child = job.process;
  try {
    if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
};
const mediaDuration = (file) => {
  const r = cp.spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8', timeout: 10000 });
  const duration = Number(r.stdout);
  return r.status === 0 && Number.isFinite(duration) && duration > 0 ? duration : 0;
};
const timeSeconds = (stamp) => {
  const parts = stamp.split(':').map(Number), seconds = parts.pop();
  return parts.reduce((total, part) => total * 60 + part, 0) * 60 + seconds;
};
ipcMain.handle('genSubs', (event, file) => {
  if (subJobs.has(event.sender.id)) return { ok: false, error: 'busy' };
  if (!hasWhisper()) return { ok: false, error: 'missing' };

  const duration = mediaDuration(file);
  let p;
  try {
    p = cp.spawn('whisper', [file, '--model', 'small', '--output_format', 'vtt', '--output_dir', path.dirname(file), '--verbose', 'True'], { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return { ok: false, error: 'spawn' };
  }

  return new Promise((resolve) => {
    const job = { process: p, cancelled: false, killTimer: null };
    subJobs.set(event.sender.id, job);
    let settled = false, highestProgress = 0, lastReported = -1, lastErrorLine = '';
    const buffers = { stdout: '', stderr: '' };
    let cancel;
    const senderDestroyed = () => cancel();
    const report = (progress) => {
      if (!Number.isFinite(progress)) return;
      highestProgress = Math.max(highestProgress, Math.min(99, progress));
      const percent = Math.floor(highestProgress);
      if (percent === lastReported) return;
      lastReported = percent;
      if (!event.sender.isDestroyed()) event.sender.send('subsProgress', { progress: percent, duration });
    };
    const parseLine = (line, stream) => {
      const clean = line.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').trim();
      const segment = clean.match(/(?:^|\[)(\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d+)?\s+-->\s+((?:\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d+)?)/);
      if (segment && duration) report(timeSeconds(segment[2]) / duration * 100);
      const bar = clean.match(/\b(\d{1,3})%\|/);
      if (bar) report(Number(bar[1]));
      if (stream === 'stderr' && clean && !bar && !segment) lastErrorLine = clean.slice(-300);
    };
    const readOutput = (stream, chunk) => {
      const lines = (buffers[stream] + chunk.toString()).split(/[\r\n]/);
      buffers[stream] = lines.pop();
      lines.forEach((line) => parseLine(line, stream));
    };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(job.killTimer);
      event.sender.removeListener('destroyed', senderDestroyed);
      if (subJobs.get(event.sender.id) === job) subJobs.delete(event.sender.id);
      resolve(result);
    };
    cancel = () => {
      if (job.cancelled || settled) return;
      job.cancelled = true;
      signalSubJob(job, 'SIGTERM');
      job.killTimer = setTimeout(() => {
        if (p.exitCode === null && p.signalCode === null) signalSubJob(job, 'SIGKILL');
      }, 3000);
    };

    p.stdout.on('data', (chunk) => readOutput('stdout', chunk));
    p.stderr.on('data', (chunk) => readOutput('stderr', chunk));
    if (!event.sender.isDestroyed()) event.sender.send('subsProgress', { progress: 0, duration });
    p.on('error', () => finish({ ok: false, error: 'spawn' }));
    p.on('close', (code) => {
      for (const stream of ['stdout', 'stderr']) if (buffers[stream]) parseLine(buffers[stream], stream);
      if (job.cancelled) finish({ ok: false, cancelled: true });
      else if (code === 0) {
        if (!event.sender.isDestroyed()) event.sender.send('subsProgress', { progress: 100, duration });
        finish({ ok: true });
      } else finish({ ok: false, error: 'process', detail: lastErrorLine });
    });
    event.sender.once('destroyed', senderDestroyed);
  });
});
ipcMain.handle('cancelSubs', (event) => {
  const job = subJobs.get(event.sender.id);
  if (!job) return false;
  if (!job.cancelled) {
    job.cancelled = true;
    signalSubJob(job, 'SIGTERM');
    job.killTimer = setTimeout(() => {
      if (job.process.exitCode === null && job.process.signalCode === null) signalSubJob(job, 'SIGKILL');
    }, 3000);
  }
  return true;
});

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(() => { loadCfg(); createWindow(); });
app.on('window-all-closed', () => app.quit());
