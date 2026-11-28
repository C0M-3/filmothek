const { app, BrowserWindow, ipcMain, dialog, Menu, shell, net } = require('electron');
const nfetch = (u, o) => (net && net.fetch ? net.fetch(u, o) : fetch(u, o));
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pathToFileURL } = require('url');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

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

// Datei finden: exakter Pfad, sonst gleicher Name mit anderer Videoendung (film.mkv ↔ film.mp4)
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
  const hidden = new Set((Array.isArray(cfg.hiddenSeries) ? cfg.hiddenSeries : []).map(safeId));
  const dirs = [[path.join(__dirname, 'reihen'), true], [userSeriesDir(), false]];
  for (const [dir, bundled] of dirs) {
    let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.json') || f.startsWith('_')) continue;
      try {
        const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        if (!s.id || (bundled && hidden.has(safeId(s.id)))) continue;
        s.eigen = !bundled;
        byId.set(s.id, s);
      }
      catch (e) { console.error('Reihe unlesbar:', f, e.message); }
    }
  }
  const lib = [...byId.values()].sort((a, b) => (a.reihenfolge ?? 99) - (b.reihenfolge ?? 99) || a.titel.localeCompare(b.titel));
  for (const s of lib) {
    s.farbe = s.farbe || '#4a5d73'; s.modus = s.modus || 'dust';
    s.coverUrl = findImage(s.cover, null);
    s.bannerUrl = findImage(s.banner, null);
    for (const g of s.gruppen || []) for (const f of g.filme || []) {
      const p = findFile(f.datei);
      f.vorhanden = !!p; f.url = p ? pathToFileURL(p).href : null; f.pfad = p;
      f.untertitelVorhanden = !!findSubtitle(p);
      f.erwartet = path.join(cfg.mediaRoot, f.datei || '');
      f.posterUrl = findImage(f.poster, p);
      f.bannerUrl = findImage(f.banner, null);
    }
  }
  return lib;
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1360, height: 840, minWidth: 900, minHeight: 600, backgroundColor: '#15171c', title: 'Filmothek', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (process.env.FILMOTHEK_SHOT) shotHook();
}

// Nur für automatische Tests (Screenshots); im Normalbetrieb ohne Wirkung.
function shotHook() {
  const base = process.env.FILMOTHEK_SHOT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  win.webContents.on('did-finish-load', async () => {
    const shots = [['home', ''], ['series', "__nav('series','beispiel')"], ['film', "__nav('film','beispiel','film-1')"],
      ['all', "__nav('all')"], ['mediathek', "__nav('mediathek')"], ['player', "__play('beispiel','film-1')"]];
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
ipcMain.handle('deleteSeries', (_, id) => {
  const seriesId = safeId(id);
  const userFile = path.join(userSeriesDir(), seriesId + '.json');
  const bundledFile = path.join(__dirname, 'reihen', seriesId + '.json');
  const hasUserFile = fs.existsSync(userFile), hasBundledFile = fs.existsSync(bundledFile);
  if (!hasUserFile && !hasBundledFile) throw new Error('Reihe nicht gefunden.');
  if (hasBundledFile) {
    const hidden = new Set((Array.isArray(cfg.hiddenSeries) ? cfg.hiddenSeries : []).map(safeId));
    hidden.add(seriesId);
    const previous = cfg.hiddenSeries;
    cfg.hiddenSeries = [...hidden];
    try { saveCfg(); } catch (error) { cfg.hiddenSeries = previous; throw error; }
  }
  if (hasUserFile) fs.unlinkSync(userFile);
  return true;
});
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

/* ---- MediathekViewWeb ---- */
const mvSearches = new Map(), mvDownloads = new Map();
const mvApiUrl = 'https://mediathekviewweb.de/api/query';
const mediaFileName = (value) => String(value || '').normalize('NFC')
  .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').slice(0, 160) || 'Mediathek-Film';
const inside = (root, target) => {
  const relPath = path.relative(root, target);
  return relPath !== '' && relPath !== '..' && !relPath.startsWith(`..${path.sep}`) && !path.isAbsolute(relPath);
};
const readUserSeries = () => {
  const entries = [];
  try {
    for (const name of fs.readdirSync(userSeriesDir())) {
      if (!name.endsWith('.json')) continue;
      try {
        const file = path.join(userSeriesDir(), name), series = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (series && typeof series.id === 'string' && typeof series.titel === 'string' && series.titel) entries.push({ file, series });
      } catch (error) { console.error('Reihe unlesbar:', name, error.message); }
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return entries;
};
const writeSeries = async (file, series) => {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.promises.writeFile(temp, JSON.stringify(series, null, 2), { flag: 'wx' });
    await fs.promises.rename(temp, file);
  } catch (error) {
    await fs.promises.rm(temp, { force: true });
    throw error;
  }
};
const existingMediathekFilm = (sourceId) => readUserSeries().flatMap(({ series }) =>
  (series.gruppen || []).flatMap((group) => group.filme || []).map((film) => ({ series, film })))
  .find(({ film }) => film.mvwId === sourceId);
const addMediathekFilm = async (record, filePath, title, seriesTitle) => {
  const userSeries = readUserSeries();
  let entry = userSeries.find(({ series }) => series.titel.trim().toLocaleLowerCase() === seriesTitle.trim().toLocaleLowerCase());
  if (!entry) {
    const usedIds = new Set();
    for (const dir of [path.join(__dirname, 'reihen'), userSeriesDir()]) {
      try {
        for (const name of fs.readdirSync(dir)) {
          if (name.endsWith('.json')) {
            usedIds.add(path.basename(name, '.json'));
            try { usedIds.add(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).id); } catch {}
          }
        }
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    const baseId = safeId(seriesTitle), id = (() => {
      let candidate = baseId, n = 2;
      while (usedIds.has(candidate)) candidate = `${baseId}-${n++}`;
      return candidate;
    })();
    entry = {
      file: path.join(userSeriesDir(), id + '.json'),
      series: { id, reihenfolge: 50, titel: seriesTitle, untertitel: 'MediathekViewWeb', farbe: '#46627f', modus: 'dust', gruppen: [] },
    };
  }
  const series = entry.series;
  series.gruppen = Array.isArray(series.gruppen) ? series.gruppen : [];
  const groupTitle = record.topic || record.channel || 'Mediathek';
  let group = series.gruppen.find((item) => item.titel === groupTitle);
  if (!group) series.gruppen.push((group = { titel: groupTitle, filme: [] }));
  group.filme = Array.isArray(group.filme) ? group.filme : [];
  if (group.filme.some((film) => film.mvwId === record.id)) throw new Error('Dieser Beitrag ist bereits in der Bibliothek eingetragen.');
  const relativePath = path.relative(cfg.mediaRoot, filePath).split(path.sep).join('/');
  const filmId = `mvw-${crypto.createHash('sha256').update(record.id).digest('hex').slice(0, 16)}`;
  const description = [record.channel && `Sender: ${record.channel}`, record.description].filter(Boolean).join('\n\n');
  group.filme.push({
    id: filmId, mvwId: record.id, titel: title, jahr: record.timestamp ? String(new Date(record.timestamp * 1000).getFullYear()) : '',
    beschreibung: description, datei: relativePath, farbe: series.farbe, modus: series.modus || 'dust',
  });
  fs.mkdirSync(userSeriesDir(), { recursive: true });
  await writeSeries(entry.file, series);
  return { seriesId: series.id, filmId };
};
ipcMain.handle('mediathekSearch', async (event, query, offset = 0) => {
  const term = String(query || '').trim();
  if (!term || term.length > 200) return { ok: false, error: 'Gib einen Suchbegriff mit höchstens 200 Zeichen ein.' };
  const start = Number.isInteger(offset) ? Math.min(10000, Math.max(0, offset)) : 0;
  try {
    const response = await nfetch(mvApiUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        queries: [{ fields: ['channel', 'topic', 'title', 'description'], query: term }],
        sortBy: 'timestamp', sortOrder: 'desc', future: false, offset: start, size: 30,
      }),
    });
    if (!response.ok) return { ok: false, error: `MediathekViewWeb antwortete mit HTTP ${response.status}.` };
    const payload = await response.json();
    if (payload.err) return { ok: false, error: Array.isArray(payload.err) ? payload.err.join(', ') : String(payload.err) };
    const result = payload.result;
    if (!result || !Array.isArray(result.results)) return { ok: false, error: 'Die Suchantwort von MediathekViewWeb hatte ein unerwartetes Format.' };
    const cache = new Map();
    const results = result.results.filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string').map((item) => {
      cache.set(item.id, item);
      const downloadable = (value) => {
        try { const url = new URL(value); return url.protocol === 'https:' && VEXT.includes(path.extname(url.pathname).toLowerCase()); }
        catch { return false; }
      };
      return {
        id: item.id, channel: String(item.channel || ''), topic: String(item.topic || ''), title: item.title,
        description: String(item.description || ''), timestamp: Number(item.timestamp) || 0,
        duration: Number(item.duration) || 0, size: Number(item.size) || 0,
        qualities: {
          hd: downloadable(item.url_video_hd),
          standard: downloadable(item.url_video),
          low: downloadable(item.url_video_low),
        },
      };
    });
    mvSearches.set(event.sender.id, cache);
    return { ok: true, results, total: Number(result.queryInfo?.totalResults) || 0, offset: start, pageSize: 30 };
  } catch (error) {
    return { ok: false, error: `Suche fehlgeschlagen: ${error.message}` };
  }
});
ipcMain.handle('downloadMediathek', async (event, { id, quality, title, seriesTitle } = {}) => {
  const senderId = event.sender.id, record = mvSearches.get(senderId)?.get(id);
  if (!record) return { ok: false, error: 'Suchtreffer abgelaufen. Bitte suche erneut.' };
  if (mvDownloads.has(senderId)) return { ok: false, error: 'Es läuft bereits ein Download.' };
  const filmTitle = String(title || '').trim().slice(0, 200), collection = String(seriesTitle || '').trim().slice(0, 120);
  if (!filmTitle || !collection) return { ok: false, error: 'Titel und Reihenname dürfen nicht leer sein.' };
  if (existingMediathekFilm(record.id)) return { ok: false, error: 'Dieser Beitrag ist bereits in deiner Bibliothek eingetragen.' };
  const urls = { hd: record.url_video_hd, standard: record.url_video, low: record.url_video_low };
  const mediaUrl = urls[quality];
  if (typeof mediaUrl !== 'string' || !mediaUrl.startsWith('https://')) return { ok: false, error: 'Diese Qualitätsstufe ist nicht verfügbar.' };
  let url;
  try { url = new URL(mediaUrl); } catch { return { ok: false, error: 'Ungültige Download-Adresse.' }; }
  const extension = path.extname(url.pathname).toLowerCase();
  if (!VEXT.includes(extension)) return { ok: false, error: 'Dieser Beitrag ist kein direkter Videodownload (zum Beispiel HLS/M3U8) und wird noch nicht unterstützt.' };
  const controller = new AbortController(), job = { controller };
  mvDownloads.set(senderId, job);
  const senderDestroyed = () => controller.abort();
  event.sender.once('destroyed', senderDestroyed);
  let tempPath = null, finalPath = null;
  try {
    fs.mkdirSync(cfg.mediaRoot, { recursive: true });
    const defaultName = mediaFileName(filmTitle) + extension;
    const picked = await dialog.showSaveDialog(win, {
      title: 'Film im Filmothek-Medienordner speichern',
      defaultPath: path.join(cfg.mediaRoot, defaultName),
      filters: [{ name: 'Videodatei', extensions: [extension.slice(1)] }],
    });
    if (picked.canceled || !picked.filePath) return { ok: false, cancelled: true };
    finalPath = path.resolve(picked.filePath);
    const selectedExtension = path.extname(finalPath).toLowerCase();
    if (!selectedExtension) finalPath += extension;
    else if (selectedExtension !== extension) return { ok: false, error: `Die Datei muss die Endung ${extension} behalten.` };
    const mediaRootPath = path.resolve(cfg.mediaRoot), mediaRoot = await fs.promises.realpath(mediaRootPath);
    const parentReal = await fs.promises.realpath(path.dirname(finalPath));
    const parentInside = parentReal === mediaRoot || inside(mediaRoot, parentReal);
    if (!inside(mediaRootPath, finalPath) || !parentInside) {
      return { ok: false, error: 'Bitte wähle einen Speicherort innerhalb des Filmothek-Medienordners.' };
    }
    if (fs.existsSync(finalPath)) return { ok: false, error: 'Am gewählten Speicherort gibt es bereits eine Datei mit diesem Namen.' };
    const sendProgress = (phase, received, total, percent) => {
      if (!event.sender.isDestroyed()) event.sender.send('mediathekDownloadProgress', { phase, received, total, percent });
    };
    sendProgress('connecting', 0, 0, null);
    const response = await nfetch(mediaUrl, { signal: controller.signal });
    if (!response.ok) throw new Error(`Der Videoserver antwortete mit HTTP ${response.status}.`);
    if (response.url && new URL(response.url).protocol !== 'https:') throw new Error('Der Videoserver leitete auf eine unsichere HTTP-Adresse weiter.');
    if (!response.body) throw new Error('Der Videoserver hat keine Datei geliefert.');
    const type = (response.headers.get('content-type') || '').toLowerCase();
    if (type.includes('mpegurl') || type.includes('x-mpegurl')) throw new Error('Dieser Beitrag ist ein HLS-Stream und kein direkter Videodownload.');
    const total = Number(response.headers.get('content-length')) || 0;
    tempPath = `${finalPath}.part-${crypto.randomUUID()}`;
    let received = 0, reported = -1, lastReportedAt = 0;
    sendProgress('downloading', received, total, total ? 0 : null);
    const progress = new Transform({
      transform(chunk, encoding, callback) {
        received += chunk.length;
        const percent = total ? Math.min(99, Math.floor(received / total * 100)) : null;
        const now = Date.now();
        if (percent !== reported || now - lastReportedAt >= 250) {
          reported = percent;
          lastReportedAt = now;
          sendProgress('downloading', received, total, percent);
        }
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body), progress, fs.createWriteStream(tempPath, { flags: 'wx' }), { signal: controller.signal });
    if (controller.signal.aborted) return { ok: false, cancelled: true };
    sendProgress('finalizing', received, total || received, 100);
    await fs.promises.link(tempPath, finalPath);
    await fs.promises.unlink(tempPath); tempPath = null;
    const added = await addMediathekFilm(record, finalPath, filmTitle, collection);
    return { ok: true, ...added };
  } catch (error) {
    if (finalPath && fs.existsSync(finalPath)) await fs.promises.rm(finalPath, { force: true });
    if (controller.signal.aborted) return { ok: false, cancelled: true };
    return { ok: false, error: `Download fehlgeschlagen: ${error.message}` };
  } finally {
    if (tempPath) await fs.promises.rm(tempPath, { force: true });
    event.sender.removeListener('destroyed', senderDestroyed);
    if (mvDownloads.get(senderId) === job) mvDownloads.delete(senderId);
  }
});
ipcMain.handle('cancelMediathekDownload', (event) => {
  const job = mvDownloads.get(event.sender.id);
  if (!job) return false;
  job.controller.abort();
  return true;
});

/* ---- Reihen teilen ---- */
const unsafe = (p) => p && (path.isAbsolute(p) || p.split(/[\\/]/).includes('..'));
const rel = (p) => (unsafe(p) ? path.basename(p) : p);
ipcMain.handle('exportSeries', async (_, id) => {
  const s = loadLib().find((x) => x.id === id); if (!s) return false;
  const o = { filmothek: 1, id: s.id, reihenfolge: s.reihenfolge, titel: s.titel, untertitel: s.untertitel, beschreibung: s.beschreibung, farbe: s.farbe, modus: s.modus, cover: rel(s.cover), banner: rel(s.banner), bannerAccent: !!s.bannerAccent,
    gruppen: (s.gruppen || []).map((g) => ({ titel: g.titel, filme: (g.filme || []).map((f) => ({ id: f.id, titel: f.titel, jahr: f.jahr, besetzung: f.besetzung, beschreibung: f.beschreibung, datei: rel(f.datei), poster: rel(f.poster), banner: rel(f.banner), farbe: f.farbe, modus: f.modus })) })) };
  const r = await dialog.showSaveDialog(win, { defaultPath: s.id + '.reihe.json', filters: [{ name: 'Filmothek-Reihe', extensions: ['json'] }] });
  if (r.canceled) return false; fs.writeFileSync(r.filePath, JSON.stringify(o, null, 2)); return true;
});
ipcMain.handle('importSeries', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Filmothek-Reihe', extensions: ['json'] }] });
  if (r.canceled) return null;
  let contents;
  try {
    contents = fs.readFileSync(r.filePaths[0], 'utf8');
  } catch (error) {
    console.error('Reihendatei konnte nicht gelesen werden:', error);
    return { error: 'read' };
  }
  let s;
  try { s = JSON.parse(contents); }
  catch (error) {
    console.error('Reihendatei enthält ungültiges JSON:', error);
    return { error: 'invalid-json' };
  }
  if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id.trim() ||
      typeof s.titel !== 'string' || !s.titel.trim() || !Array.isArray(s.gruppen) ||
      s.gruppen.some((g) => !g || typeof g !== 'object' || Array.isArray(g) || typeof g.titel !== 'string' ||
        (g.filme !== undefined && !Array.isArray(g.filme)) ||
        (g.filme || []).some((f) => !f || typeof f !== 'object' || Array.isArray(f) ||
          typeof f.id !== 'string' || typeof f.titel !== 'string' ||
          ['datei', 'poster', 'banner'].some((key) => f[key] != null && typeof f[key] !== 'string'))) ||
      ['cover', 'banner'].some((key) => s[key] != null && typeof s[key] !== 'string')) {
    return { error: 'invalid-series' };
  }
  s.id = safeId(s.id); s.cover = rel(s.cover); s.banner = rel(s.banner);
  for (const g of s.gruppen) for (const f of g.filme || []) { f.datei = rel(f.datei); f.poster = rel(f.poster); f.banner = rel(f.banner); }
  try {
    fs.mkdirSync(userSeriesDir(), { recursive: true });
    fs.writeFileSync(path.join(userSeriesDir(), s.id + '.json'), JSON.stringify(s, null, 2));
    return s.id;
  } catch (error) {
    console.error('Importierte Reihe konnte nicht gespeichert werden:', error);
    return { error: 'write' };
  }
});

/* ---- Filmdaten (TMDB) ---- */
ipcMain.handle('tmdb', async (_, { q, year, seriesQuery, includePoster = true, includeBanner = true } = {}) => {
  const key = String(cfg.tmdbKey || '').trim().replace(/^Bearer\s+/i, '');
  const directEpisodeQuery = /^https?:\/\/(?:www\.)?themoviedb\.org\/tv\/\d+(?:-[^/]+)?\/season\/\d+\/episode\/\d+/i.test(String(q || '').trim());
  if (!key) return { error: 'key' };
  const bearer = key.startsWith('eyJ'), headers = bearer ? { Authorization: `Bearer ${key}` } : {};
  try {
    const downloadImage = async (imagePath, size, movieId, type) => {
      try {
        const extension = path.extname(imagePath).toLowerCase();
        if (!imagePath.startsWith('/') || imagePath.includes('..') || !IEXT.includes(extension)) throw new Error('TMDB lieferte einen ungültigen Bildpfad.');
        const response = await nfetch(`https://image.tmdb.org/t/p/${size}${imagePath}`);
        if (!response.ok) throw new Error(`Bildserver antwortete mit HTTP ${response.status}.`);
        if (!(response.headers.get('content-type') || '').startsWith('image/')) throw new Error('Bildserver lieferte keine Bilddatei.');
        const data = Buffer.from(await response.arrayBuffer());
        if (!data.length) throw new Error('Bilddatei ist leer.');
        const dir = path.join(app.getPath('userData'), 'posters');
        await fs.promises.mkdir(dir, { recursive: true });
        const imagePathOnDisk = path.join(dir, `tmdb-${movieId}-${type}${extension}`);
        await fs.promises.writeFile(imagePathOnDisk, data);
        return { path: imagePathOnDisk };
      } catch (error) {
        console.error(`TMDB-${type} konnte nicht geladen werden:`, error.message);
        return { error: type, detail: error.message };
      }
    };
    const request = async (endpoint, params = {}) => {
      const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
      url.searchParams.set('language', 'de-DE');
      if (!bearer) url.searchParams.set('api_key', key);
      for (const [name, value] of Object.entries(params)) if (value) url.searchParams.set(name, value);
      const response = await nfetch(url.toString(), { headers });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const error = new Error(payload?.status_message || `TMDB antwortete mit HTTP ${response.status}.`);
        error.status = response.status;
        throw error;
      }
      if (!payload) throw new Error('TMDB lieferte eine ungültige Antwort.');
      return payload;
    };
    const title = String(q || '').trim();
    const searchTerms = [...new Set([
      title,
      title.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim(),
      title.split(/\s+[|–—]\s+|\s+-\s+/)[0].trim(),
    ].filter(Boolean))];
    const searchYear = /^\d{4}$/.test(String(year || '')) ? String(year) : '';
    const normalizeTitle = (value) => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const episodeReference = (() => {
      try {
        const url = new URL(title);
        if (!['themoviedb.org', 'www.themoviedb.org'].includes(url.hostname)) return null;
        const match = url.pathname.match(/^\/tv\/(\d+)(?:-[^/]+)?\/season\/(\d+)\/episode\/(\d+)(?:\/|$)/);
        return match ? { seriesId: match[1], seasonNumber: match[2], episodeNumber: match[3] } : null;
      } catch { return null; }
    })();
    const episodeMetadata = async (show, episode, directEpisode = false) => {
      const seasonNumber = episode.season_number;
      const episodeNumber = episode.episode_number;
      const imageId = `${show.id}-s${seasonNumber}e${episodeNumber}`;
      const [poster, banner] = await Promise.all([
        includePoster && show.poster_path ? downloadImage(show.poster_path, 'w500', imageId, 'poster') : null,
        includeBanner && (episode.still_path || show.backdrop_path) ? downloadImage(episode.still_path || show.backdrop_path, 'w1280', imageId, 'banner') : null,
      ]);
      const imageErrors = [poster, banner].filter((image) => image?.error)
        .map((image) => `${image.error === 'poster' ? 'Plakat' : 'Banner'}: ${image.detail}`);
      const airDate = episode.air_date || '';
      return {
        jahr: airDate.slice(0, 4), beschreibung: episode.overview || show.overview,
        besetzung: (episode.guest_stars || []).slice(0, 3).map((person) => person.name).join(', '),
        poster: poster?.path || null, banner: banner?.path || null,
        matchTitle: episode.name, matchYear: airDate.slice(0, 4), isEpisode: true, directEpisode,
        imageError: imageErrors.length ? `Bild-Download fehlgeschlagen – ${imageErrors.join('; ')}.` : '',
      };
    };
    const findEpisodeByTitle = async (seriesName) => {
      if (!seriesName) return null;
      const search = await request('/search/tv', { query: seriesName, year: searchYear });
      if (!search.results?.length) return null;
      const wantedSeries = normalizeTitle(seriesName);
      const showResult = search.results.find((item) =>
        normalizeTitle(item.name) === wantedSeries || normalizeTitle(item.original_name) === wantedSeries) || search.results[0];
      const show = await request(`/tv/${showResult.id}`);
      const seasons = (show.seasons || []).filter((season) => Number.isInteger(season.season_number));
      const seasonResults = await Promise.all(seasons.map((season) => request(`/tv/${show.id}/season/${season.season_number}`)));
      const episodes = seasonResults.flatMap((season) => season.episodes || []);
      const matchingEpisodes = episodes.filter((episode) => normalizeTitle(episode.name) === normalizeTitle(title));
      const episode = matchingEpisodes.find((item) => searchYear && item.air_date?.startsWith(searchYear)) || matchingEpisodes[0];
      return episode ? episodeMetadata(show, episode) : null;
    };
    if (episodeReference) {
      const [show, episode] = await Promise.all([
        request(`/tv/${episodeReference.seriesId}`),
        request(`/tv/${episodeReference.seriesId}/season/${episodeReference.seasonNumber}/episode/${episodeReference.episodeNumber}`),
      ]);
      return episodeMetadata(show, episode, true);
    }

    let search, queryUsed = '', searchedWithoutYear = false;
    for (const term of searchTerms) {
      search = await request('/search/movie', { query: term, year: searchYear });
      if (search.results?.length) { queryUsed = term; break; }
      if (searchYear) {
        search = await request('/search/movie', { query: term });
        if (search.results?.length) { queryUsed = term; searchedWithoutYear = true; break; }
      }
    }
    const movie = search?.results?.[0];
    const movieYear = (movie?.release_date || '').slice(0, 4);
    const exactMovie = movie && normalizeTitle(movie.title) === normalizeTitle(title) && (!searchYear || !movieYear || movieYear === searchYear);
    const episode = seriesQuery && (!exactMovie || !movie) ? await findEpisodeByTitle(String(seriesQuery).trim()) : null;
    if (episode) return episode;
    if (!movie) return { error: 'none', searchedWithoutYear: !!searchYear, usedTitleFallback: searchTerms.length > 1, searchedTv: !!seriesQuery };
    const [credits, poster, banner] = await Promise.all([
      request(`/movie/${movie.id}/credits`),
      includePoster && movie.poster_path ? downloadImage(movie.poster_path, 'w500', movie.id, 'poster') : null,
      includeBanner && movie.backdrop_path ? downloadImage(movie.backdrop_path, 'w1280', movie.id, 'banner') : null,
    ]);
    const imageErrors = [poster, banner].filter((image) => image?.error)
      .map((image) => `${image.error === 'poster' ? 'Plakat' : 'Banner'}: ${image.detail}`);
    return {
      jahr: movieYear, beschreibung: movie.overview,
      besetzung: (credits.cast || []).slice(0, 3).map((person) => person.name).join(', '),
      poster: poster?.path || null, banner: banner?.path || null,
      matchTitle: movie.title, matchYear: movieYear,
      queryUsed, searchedWithoutYear, usedTitleFallback: queryUsed !== title,
      imageError: imageErrors.length ? `Bild-Download fehlgeschlagen – ${imageErrors.join('; ')}.` : '',
    };
  } catch (error) {
    console.error('TMDB-Abfrage fehlgeschlagen:', error.message);
    if (error.status === 404) return { error: 'none', directEpisode: directEpisodeQuery, searchedTv: !!seriesQuery };
    if (error.status === 401 || error.status === 403) return { error: 'auth' };
    if (error.status === 429) return { error: 'rate' };
    return { error: 'net' };
  }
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
