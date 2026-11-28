(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ic = (n, c = '') => `<svg viewBox="0 0 24 24" class="${c}" aria-hidden="true">${{
  x: '<path d="M6 6l12 12M18 6L6 18"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>', img: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 18 5-5 4 4 2-2 3 3"/>',
}[n]}</svg>`;
const ed = $('#editor');
const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reihe';
const base = (p) => p.split(/[\\/]/).pop();
const nice = (p) => { const n = base(p).replace(/\.[^.]+$/, '').replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim(); return n.charAt(0).toUpperCase() + n.slice(1); };
const comparableTitle = (value) => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let S, confirmDel = false, originalS = '', saving = false;

function open(id, files = [], title = '') {
  const src = id && __fm.lib().find((x) => x.id === id);
  S = src ? { id: src.id, eigen: !!src.eigen, reihenfolge: src.reihenfolge, titel: src.titel, untertitel: src.untertitel || '', beschreibung: src.beschreibung || '', farbe: src.farbe || '#46627f', modus: src.modus, cover: src.cover || null, banner: src.banner || null, bannerAccent: !!src.bannerAccent,
    films: (src.gruppen || []).flatMap((g) => (g.filme || []).map((f) => ({ id: f.id, gruppe: g.titel, titel: f.titel, jahr: f.jahr || '', besetzung: f.besetzung || '', beschreibung: f.beschreibung || '', datei: f.datei || '', poster: f.poster || null, banner: f.banner || null, farbe: f.farbe, modus: f.modus }))) }
    : { id: '', eigen: false, titel: '', untertitel: '', beschreibung: '', farbe: '#e8590c', cover: null, banner: null, bannerAccent: false, films: [] };
  confirmDel = false; if (title && !S.titel) S.titel = title;
  files.forEach((p) => S.films.push({ gruppe: '', titel: nice(p), jahr: '', besetzung: '', beschreibung: '', datei: p, poster: null }));
  originalS = JSON.stringify(S); draw(); ed.showModal(); ed.querySelector('[data-k=titel]').focus();
}
function closeEditor() {
  if (saving) return;
  if (JSON.stringify(S) !== originalS && !window.confirm('Ungespeicherte Änderungen verwerfen?')) return;
  ed.close();
}
const fld = (label, k, v, tag = 'input', extra = '') => `<label class="fld"><span>${label}</span>${tag === 'textarea' ? `<textarea data-k="${k}" rows="2">${esc(v)}</textarea>` : `<input data-k="${k}" value="${esc(v)}" ${extra}>`}</label>`;
function draw() {
  const filmRows = S.films.map((f, i) => `<div class="fr" data-i="${i}">
    <div class="frh"><b>${esc(f.titel || 'Neuer Film')}</b><button type="button" class="icon" data-do="rm" data-i="${i}" aria-label="Film entfernen" title="Film entfernen">${ic('trash')}</button></div>
    <div class="frg">${fld('Titel', 'titel', f.titel, 'input', `data-i="${i}"`)}${fld('Jahr', 'jahr', f.jahr, 'input', `data-i="${i}"`)}${fld('Gruppe', 'gruppe', f.gruppe, 'input', `data-i="${i}" placeholder="Filme"`)}</div>
    <div class="pickrow"><button type="button" class="btn sm" data-do="file" data-i="${i}">${ic('file')}Videodatei</button><code>${esc(f.datei || 'keine Datei gewählt')}</code></div>
    <div class="pickrow tmdb-row">${fld('TMDB-Suchbegriff oder Folgen-Link', 'tmdbQuery', f.tmdbQuery, 'input', `data-i="${i}" placeholder="leer = Filmtitel oder TMDB-Link"`)}${fld('TV-Serie (bei Folgen)', 'tmdbSeries', f.tmdbSeries || S.titel, 'input', `data-i="${i}" placeholder="z. B. Rentnercops"`)}<button type="button" class="btn sm" data-do="meta" data-i="${i}">Infos &amp; Bilder laden</button></div>
    <div class="pickrow"><button type="button" class="btn sm" data-do="poster" data-i="${i}">${ic('img')}Plakat</button><code>${esc(f.poster || 'optional')}</code></div>
    <div class="pickrow"><button type="button" class="btn sm" data-do="film-banner" data-i="${i}">${ic('img')}Banner</button>${f.banner ? `<button type="button" class="btn sm" data-do="clear-film-banner" data-i="${i}">Entfernen</button>` : ''}<code>${esc(f.banner || 'optional, breitformatig')}</code></div>
    ${fld('Besetzung', 'besetzung', f.besetzung, 'input', `data-i="${i}"`)}${fld('Beschreibung', 'beschreibung', f.beschreibung, 'textarea', `data-i="${i}"`).replace('<textarea', `<textarea data-i="${i}"`)}</div>`).join('');
  ed.innerHTML = `<form method="dialog" id="ef"><div class="eh"><h3>${S.id ? 'Reihe bearbeiten' : 'Neue Reihe'}</h3><button type="button" class="icon" data-do="close" aria-label="Schließen">${ic('x')}</button></div>
  <div class="eb">${fld('Titel der Reihe', 'titel', S.titel)}${fld('Untertitel', 'untertitel', S.untertitel)}${fld('Beschreibung', 'beschreibung', S.beschreibung, 'textarea')}
  <div class="pickrow"><label class="fld color"><span>Farbe</span><input type="color" data-k="farbe" value="${esc(S.farbe)}"></label><button type="button" class="btn sm" data-do="cover">${ic('img')}Titelbild</button>${S.cover ? `<button type="button" class="btn sm" data-do="clear-cover">Entfernen</button>` : ''}<code>${esc(S.cover || 'optional')}</code></div>
  <div class="pickrow"><button type="button" class="btn sm" data-do="banner">${ic('img')}Reihenbanner</button>${S.banner ? `<button type="button" class="btn sm" data-do="clear-banner">Entfernen</button>` : ''}<code>${esc(S.banner || 'optional, breitformatig')}</code></div>
  <label class="banner-accent"><input type="checkbox" data-k="bannerAccent" ${S.bannerAccent ? 'checked' : ''}><span>Akzentfarbe automatisch aus dem aktuellen Banner ableiten</span></label>
  <div class="fh"><h4>Filme <small>${S.films.length}</small></h4><div><button type="button" class="btn sm pri" data-do="add">${ic('plus')}Videodateien hinzufügen</button> <button type="button" class="btn sm" data-do="blank">Leerer Eintrag</button></div></div>
  ${filmRows || '<p class="empty">Noch keine Filme. Wähle mehrere Videodateien auf einmal, Titel werden aus den Dateinamen erzeugt.</p>'}</div>
  <div class="ef">${S.id ? `<button type="button" class="btn danger" data-do="del">${ic('trash')}${confirmDel ? 'Wirklich löschen' : 'Reihe löschen'}</button>` : '<span></span>'}<div><button type="button" class="btn" data-do="close">Abbrechen</button> <button type="button" class="btn pri" data-do="save">Reihe speichern</button></div></div></form>`;
}
ed.addEventListener('input', (e) => {
  const k = e.target.dataset.k; if (!k) return; const i = e.target.dataset.i;
  (i === undefined ? S : S.films[+i])[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (k === 'titel' && i !== undefined) e.target.closest('.fr').querySelector('.frh b').textContent = e.target.value || 'Neuer Film';
});
const toast = window.toast;
async function save() {
  if (saving) return;
  if (!S.titel.trim()) { toast('Gib der Reihe einen Titel.'); ed.querySelector('[data-k=titel]').focus(); return; }
  const used = new Set(__fm.lib().filter((x) => x.id !== S.id).map((x) => x.id));
  let id = S.id || slug(S.titel), n = 2; if (!S.id) while (used.has(id)) id = slug(S.titel) + '-' + n++;
  const ids = new Set(), groups = [];
  for (const f of S.films) {
    let fid = f.id || slug(f.titel || nice(f.datei || 'film')); while (ids.has(fid)) fid += '-2'; ids.add(fid);
    const gt = (f.gruppe || '').trim() || 'Filme'; let g = groups.find((x) => x.titel === gt); if (!g) groups.push((g = { titel: gt, filme: [] }));
    g.filme.push({ id: fid, titel: f.titel || nice(f.datei || 'Film'), jahr: f.jahr, besetzung: f.besetzung, beschreibung: f.beschreibung, datei: f.datei, poster: f.poster || undefined, banner: f.banner || undefined, farbe: f.farbe || S.farbe, modus: f.modus || 'dust' });
  }
  saving = true;
  const saveButton = ed.querySelector('[data-do=save]'); saveButton.disabled = true;
  try {
    await api.saveSeries({ id, reihenfolge: S.reihenfolge ?? 50, titel: S.titel.trim(), untertitel: S.untertitel, beschreibung: S.beschreibung, farbe: S.farbe, modus: S.modus || 'dust', cover: S.cover, banner: S.banner || undefined, bannerAccent: S.bannerAccent, gruppen: groups });
  } catch (error) {
    console.error('Reihe konnte nicht gespeichert werden:', error);
    toast(`Reihe konnte nicht gespeichert werden: ${error.message || error}`, 'error');
    saving = false; if (saveButton.isConnected) saveButton.disabled = false;
    return;
  }
  saving = false; ed.close();
  try {
    await __fm.reload(); __nav('series', id); toast('Reihe gespeichert.', 'success');
  } catch (error) {
    console.error('Gespeicherte Reihe konnte nicht neu geladen werden:', error);
    toast('Reihe wurde gespeichert, aber die Bibliothek konnte nicht aktualisiert werden. Bitte lade die Ansicht neu.', 'error');
  }
}
ed.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'); if (!b) return; const d = b.dataset.do, i = +b.dataset.i;
  if (d === 'close') closeEditor();
  else if (d === 'save') save();
  else if (d === 'rm') { S.films.splice(i, 1); draw(); }
  else if (d === 'blank') { S.films.push({ gruppe: '', titel: '', jahr: '', besetzung: '', beschreibung: '', datei: '', poster: null, banner: null }); draw(); }
  else if (d === 'add') { const ps = await api.pickFiles('video'); ps.forEach((p) => S.films.push({ gruppe: '', titel: nice(p), jahr: '', besetzung: '', beschreibung: '', datei: p, poster: null, banner: null })); draw(); }
  else if (d === 'file') { const [p] = await api.pickFiles('video'); if (p) { S.films[i].datei = p; if (!S.films[i].titel) S.films[i].titel = nice(p); draw(); } }
  else if (d === 'poster') { const [p] = await api.pickFiles('image'); if (p) { S.films[i].poster = p; draw(); } }
  else if (d === 'cover') { const [p] = await api.pickFiles('image'); if (p) { S.cover = p; draw(); } }
  else if (d === 'banner') { const [p] = await api.pickFiles('image'); if (p) { S.banner = p; draw(); } }
  else if (d === 'film-banner') { const [p] = await api.pickFiles('image'); if (p) { S.films[i].banner = p; draw(); } }
  else if (d === 'clear-cover') { S.cover = null; draw(); }
  else if (d === 'clear-banner') { S.banner = null; draw(); }
  else if (d === 'clear-film-banner') { S.films[i].banner = null; draw(); }
  else if (d === 'meta') {
    const f = S.films[i], searchQuery = String(f.tmdbQuery || '').trim() || String(f.titel || '').trim();
    if (!searchQuery) { toast('Gib einen Filmtitel oder TMDB-Suchbegriff ein.', 'error'); return; }
    const existingArtwork = [['Plakat', f.poster], ['Banner', f.banner]].filter(([, image]) => image).map(([label]) => label);
    if (existingArtwork.length && !window.confirm(
      `Für diesen Film gibt es bereits ${existingArtwork.join(' und ')}. Wenn TMDB neue Bilder findet, werden sie ersetzt. Falls TMDB für ein Bild kein neues findet, bleibt das vorhandene erhalten.\n\nTMDB-Suche fortsetzen?`,
    )) {
      toast('TMDB-Suche abgebrochen; vorhandene Bilder bleiben unverändert.');
      return;
    }
    b.disabled = true; toast(`Suche bei TMDB nach „${searchQuery}“${f.jahr ? ` (${f.jahr})` : ''} …`, '', 0);
    let r;
    try {
      r = await api.tmdb({
        q: searchQuery, year: f.jahr, seriesQuery: String(f.tmdbSeries || S.titel || '').trim(),
        includePoster: true, includeBanner: true,
      });
    } catch (error) {
      console.error('TMDB-Abfrage fehlgeschlagen:', error);
      toast(`TMDB-Abfrage fehlgeschlagen: ${error.message || error}`, 'error');
      b.disabled = false; return;
    }
    const errors = {
      key: 'Trage zuerst deinen TMDB-Schlüssel in den Einstellungen ein.',
      auth: 'Der TMDB-Schlüssel ist ungültig oder wurde abgelehnt.',
      rate: 'TMDB hat zu viele Anfragen erhalten. Bitte versuche es später erneut.',
      net: 'TMDB konnte nicht erreicht werden. Prüfe deine Internetverbindung.',
    };
    if (r.error === 'none') {
      const retries = [r.searchedWithoutYear && 'auch ohne Jahr', r.usedTitleFallback && 'mit gekürztem Titel'].filter(Boolean);
      const searched = retries.length ? `; gesucht wurde ${retries.join(' und ')}` : '';
      const contentType = r.directEpisode ? 'die Folge' : r.searchedTv ? 'einen passenden Film oder eine passende Folge' : 'den Film';
      toast(`TMDB hat für „${searchQuery}“${f.jahr ? ` (${f.jahr})` : ''} ${contentType} nicht gefunden${searched}. Prüfe Titel und Serienname oder füge den TMDB-Link der Folge ein.`, 'error');
      b.disabled = false; return;
    }
    if (r.error) { toast(errors[r.error] || 'TMDB-Abfrage fehlgeschlagen.', 'error'); b.disabled = false; return; }
    const matchTitle = r.matchTitle || f.titel, matchYear = r.matchYear || r.jahr;
    const titleMismatch = !r.directEpisode && comparableTitle(matchTitle) !== comparableTitle(searchQuery);
    const yearMismatch = !!(f.jahr && matchYear && f.jahr !== matchYear);
    const reasons = [
      titleMismatch && 'der gefundene Titel weicht ab',
      yearMismatch && 'das Jahr weicht ab',
      r.searchedWithoutYear && 'die Suche erfolgte ohne Jahr',
      r.usedTitleFallback && 'es wurde ein gekürzter Titel verwendet',
    ].filter(Boolean);
    if (reasons.length && !window.confirm(`TMDB-Treffer: „${matchTitle}“${matchYear ? ` (${matchYear})` : ''}.\n${reasons.join('; ')}.\n\nDiesen Treffer übernehmen?`)) {
      toast('TMDB-Treffer nicht übernommen. Prüfe Titel und Jahr oder passe die Suche an.', 'error');
      b.disabled = false; return;
    }
    const hadArtwork = !!(f.poster || f.banner), loadedArtwork = !!(r.poster || r.banner);
    Object.assign(f, {
      jahr: f.jahr || r.jahr, beschreibung: f.beschreibung || r.beschreibung,
      besetzung: f.besetzung || r.besetzung, poster: r.poster || f.poster, banner: r.banner || f.banner,
    });
    draw();
    const details = [matchTitle, matchYear].filter(Boolean).join(' · ');
    const message = r.imageError
      ? `${r.imageError}${loadedArtwork ? ' Andere verfügbare Bilder wurden geladen.' : ''}`
      : loadedArtwork ? `TMDB-Treffer „${details}“ übernommen; Infos und Bilder geladen.`
        : hadArtwork ? `TMDB-Treffer „${details}“ übernommen; vorhandene Bilder wurden beibehalten, TMDB hatte kein weiteres Bild.`
          : `TMDB-Treffer „${details}“ übernommen, aber TMDB stellt kein Bild bereit.`;
    toast(message, r.imageError ? 'error' : 'success');
  }
  else if (d === 'del') {
    if (!confirmDel) { confirmDel = true; draw(); return; }
    try { await api.deleteSeries(S.id); }
    catch (error) { toast(`Reihe konnte nicht gelöscht werden: ${error.message || error}`, 'error'); return; }
    ed.close();
    try { await __fm.reload(); __nav('list'); toast('Reihe gelöscht.', 'success'); }
    catch (error) {
      console.error('Gelöschte Reihe konnte nicht neu geladen werden:', error);
      toast('Reihe wurde gelöscht, aber die Bibliothek konnte nicht aktualisiert werden. Bitte lade die Ansicht neu.', 'error');
    }
  }
});
ed.addEventListener('cancel', (e) => { e.preventDefault(); closeEditor(); });
ed.addEventListener('click', (e) => { if (e.target === ed) closeEditor(); });
document.addEventListener('mousedown', (e) => { if (e.target.closest('[data-note-command]')) e.preventDefault(); });
document.addEventListener('input', (e) => {
  const tags = e.target.closest('#film-tags');
  if (tags) {
    const mine = tags.closest('.mine'), k = mine.dataset.mk, o = __fm.meta();
    o[k] = { ...(o[k] || {}), tags: __fm.parseTags(tags.value) }; __fm.saveMeta();
    return;
  }
  const editor = e.target.closest('#note');
  if (!editor) return;
  const mine = editor.closest('.mine'), k = mine.dataset.mk, o = __fm.meta();
  o[k] = { ...(o[k] || {}), n: __fm.noteToMarkdown(editor) }; __fm.saveMeta();
});
let gen = false;
const substatus = $('#substatus'), substatusText = $('#substatus-text'), substatusDetail = $('#substatus-detail'), subprogress = $('#subprogress');
const durationText = (seconds) => {
  const total = Math.max(0, Math.floor(seconds || 0)), hours = Math.floor(total / 3600), minutes = Math.floor(total % 3600 / 60), secs = total % 60;
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : String(minutes)) + ':' + String(secs).padStart(2, '0');
};
api.onSubsProgress(({ progress, duration }) => {
  if (!gen) return;
  subprogress.value = progress;
  substatusDetail.textContent = duration
    ? `${durationText(duration * progress / 100)} / ${durationText(duration)} · ${progress}%`
    : `${progress}%`;
});
$('#substatus-cancel').addEventListener('click', async (e) => {
  if (!gen) return;
  e.currentTarget.disabled = true;
  substatusText.textContent = 'Abbruch läuft …';
  try { await api.cancelSubs(); }
  catch (error) { toast(`Abbruch fehlgeschlagen: ${error.message}`, 'error'); }
});
document.addEventListener('click', async (e) => {
  document.querySelectorAll('.subtitle-menu[open]').forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; });
  const noteCommand = e.target.closest('[data-note-command]');
  if (noteCommand) {
    const editor = noteCommand.closest('.note-box').querySelector('#note');
    editor.focus();
    const commands = {
      bold: ['bold'],
      italic: ['italic'],
      heading: ['formatBlock', 'h2'],
      list: ['insertUnorderedList'],
      quote: ['formatBlock', 'blockquote'],
      code: ['formatBlock', 'pre'],
    }[noteCommand.dataset.noteCommand];
    if (commands) {
      document.execCommand(commands[0], false, commands[1]);
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  const st = e.target.closest('[data-star]');
  if (st) { const m = st.closest('.mine'), k = m.dataset.mk, n = +st.dataset.star, o = __fm.meta(), c = (o[k] || {}).r || 0; o[k] = { ...(o[k] || {}), r: c === n ? 0 : n }; __fm.saveMeta(); m.querySelectorAll('.star').forEach((b, i) => b.classList.toggle('on', i < o[k].r)); return; }
  const ng = e.target.closest('[data-newgrp]');
  if (ng) { const g = __fm.groups()[+ng.dataset.newgrp], s = g.dir && __fm.lib().find((x) => (x.gruppen || []).some((gr) => (gr.filme || []).some((f) => (f.datei || '').startsWith(g.dir + '/'))));
    open(s ? s.id : null, g.files, s ? '' : g.dir.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase())); return; }
  const ig = e.target.closest('[data-ign]'); if (ig) { __fm.ignore(+ig.dataset.ign); return; }
  const ex = e.target.closest('[data-act=export]'); if (ex) { if (await api.exportSeries(ex.dataset.id)) toast('Reihe exportiert, ohne Filmdateien.'); return; }
  if (e.target.closest('[data-act=import]')) {
    if ($('#panel').open) $('#panel').close();
    let id;
    try { id = await api.importSeries(); }
    catch (error) { toast(`Import fehlgeschlagen: ${error.message || error}`, 'error'); return; }
    if (!id) return;
    if (id.error) {
      const messages = {
        read: 'Die Datei konnte nicht gelesen werden.',
        'invalid-json': 'Die Datei enthält kein gültiges JSON.',
        'invalid-series': 'Die Datei enthält keine gültige Filmothek-Reihe.',
        write: 'Die Reihe konnte nicht im Filmothek-Ordner gespeichert werden.',
      };
      toast(messages[id.error] || 'Die Reihe konnte nicht importiert werden.', 'error'); return;
    }
    try {
      await __fm.reload(); __nav('series', id); toast('Reihe importiert. Lege die Filmdateien in deinen Medienordner.', 'success');
    } catch (error) {
      console.error('Importierte Reihe konnte nicht neu geladen werden:', error);
      toast('Reihe wurde importiert, aber die Bibliothek konnte nicht aktualisiert werden. Bitte lade die Ansicht neu.', 'error');
    }
    return;
  }
  const gs = e.target.closest('[data-act=gensubs]');
  if (gs && !gen) {
    gs.closest('.subtitle-menu')?.removeAttribute('open');
    gen = true;
    const [sid, fid] = gs.dataset.k.split('|'), f = __fm.lib().find((x) => x.id === sid).gruppen.flatMap((g) => g.filme).find((x) => x.id === fid);
    substatus.hidden = false; substatusText.textContent = `Untertitel für „${f.titel}“ werden erstellt …`;
    substatusDetail.textContent = 'Whisper wird gestartet';
    subprogress.removeAttribute('value');
    $('#substatus-cancel').disabled = false;
    document.querySelectorAll('[data-act=gensubs]').forEach((button) => (button.disabled = true));
    let result;
    try { result = await api.genSubs(f.pfad); }
    catch (error) { result = { ok: false, error: 'request', detail: error.message }; }
    gen = false; substatus.hidden = true;
    document.querySelectorAll('[data-act=gensubs]').forEach((button) => (button.disabled = false));
    if (result.ok) { await __fm.reload(); toast('Untertitel erfolgreich erstellt. Im Player unter CC einschalten.', 'success'); }
    else if (result.cancelled) toast('Untertitelgenerierung wurde abgebrochen.');
    else {
      const message = {
        missing: 'Whisper wurde nicht gefunden. Prüfe Installation und PATH.',
        busy: 'Es läuft bereits eine Untertitelgenerierung.',
        spawn: 'Whisper konnte nicht gestartet werden.',
        process: `Whisper ist mit einem Fehler beendet worden. Prüfe ffmpeg und die Whisper-Ausgabe.${result.detail ? ` ${result.detail}` : ''}`,
        request: `Die Untertitelgenerierung ist fehlgeschlagen: ${result.detail}`,
      }[result.error] || 'Untertitel konnten nicht erzeugt werden.';
      toast(message, 'error');
    }
    return;
  }
  const r = e.target.closest('[data-rail]'); if (r) { const t = r.closest('.rail').querySelector('.track'); t.scrollBy({ left: +r.dataset.rail * t.clientWidth * .85, behavior: 'smooth' }); return; }
  const a = e.target.closest('[data-act=new],[data-act=edit]'); if (a) open(a.dataset.act === 'edit' ? a.dataset.id : null);
});
})();
