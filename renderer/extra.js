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
let S, confirmDel = false;

function open(id, files = [], title = '') {
  const src = id && __fm.lib().find((x) => x.id === id);
  S = src ? { id: src.id, eigen: !!src.eigen, reihenfolge: src.reihenfolge, titel: src.titel, untertitel: src.untertitel || '', beschreibung: src.beschreibung || '', farbe: src.farbe || '#46627f', modus: src.modus, cover: src.cover || null, banner: src.banner || null, bannerAccent: !!src.bannerAccent,
    films: (src.gruppen || []).flatMap((g) => (g.filme || []).map((f) => ({ id: f.id, gruppe: g.titel, titel: f.titel, jahr: f.jahr || '', besetzung: f.besetzung || '', beschreibung: f.beschreibung || '', datei: f.datei || '', poster: f.poster || null, banner: f.banner || null, farbe: f.farbe, modus: f.modus }))) }
    : { id: '', eigen: false, titel: '', untertitel: '', beschreibung: '', farbe: '#e8590c', cover: null, banner: null, bannerAccent: false, films: [] };
  confirmDel = false; if (title && !S.titel) S.titel = title;
  files.forEach((p) => S.films.push({ gruppe: '', titel: nice(p), jahr: '', besetzung: '', beschreibung: '', datei: p, poster: null })); draw(); ed.showModal(); ed.querySelector('[data-k=titel]').focus();
}
const fld = (label, k, v, tag = 'input', extra = '') => `<label class="fld"><span>${label}</span>${tag === 'textarea' ? `<textarea data-k="${k}" rows="2">${esc(v)}</textarea>` : `<input data-k="${k}" value="${esc(v)}" ${extra}>`}</label>`;
function draw() {
  const filmRows = S.films.map((f, i) => `<div class="fr" data-i="${i}">
    <div class="frh"><b>${esc(f.titel || 'Neuer Film')}</b><button type="button" class="icon" data-do="rm" data-i="${i}" aria-label="Film entfernen" title="Film entfernen">${ic('trash')}</button></div>
    <div class="frg">${fld('Titel', 'titel', f.titel, 'input', `data-i="${i}"`)}${fld('Jahr', 'jahr', f.jahr, 'input', `data-i="${i}"`)}${fld('Gruppe', 'gruppe', f.gruppe, 'input', `data-i="${i}" placeholder="Filme"`)}</div>
    <div class="pickrow"><button type="button" class="btn sm" data-do="file" data-i="${i}">${ic('file')}Videodatei</button><button type="button" class="btn sm" data-do="meta" data-i="${i}">Infos laden</button><code>${esc(f.datei || 'keine Datei gewählt')}</code></div>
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
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 4000); };
async function save() {
  if (!S.titel.trim()) { toast('Gib der Reihe einen Titel.'); ed.querySelector('[data-k=titel]').focus(); return; }
  const used = new Set(__fm.lib().filter((x) => x.id !== S.id).map((x) => x.id));
  let id = S.id || slug(S.titel), n = 2; if (!S.id) while (used.has(id)) id = slug(S.titel) + '-' + n++;
  const ids = new Set(), groups = [];
  for (const f of S.films) {
    let fid = f.id || slug(f.titel || nice(f.datei || 'film')); while (ids.has(fid)) fid += '-2'; ids.add(fid);
    const gt = (f.gruppe || '').trim() || 'Filme'; let g = groups.find((x) => x.titel === gt); if (!g) groups.push((g = { titel: gt, filme: [] }));
    g.filme.push({ id: fid, titel: f.titel || nice(f.datei || 'Film'), jahr: f.jahr, besetzung: f.besetzung, beschreibung: f.beschreibung, datei: f.datei, poster: f.poster || undefined, banner: f.banner || undefined, farbe: f.farbe || S.farbe, modus: f.modus || 'dust' });
  }
  await api.saveSeries({ id, reihenfolge: S.reihenfolge ?? 50, titel: S.titel.trim(), untertitel: S.untertitel, beschreibung: S.beschreibung, farbe: S.farbe, modus: S.modus || 'dust', cover: S.cover, banner: S.banner || undefined, bannerAccent: S.bannerAccent, gruppen: groups });
  await __fm.reload(); ed.close(); __nav('series', id); toast('Reihe gespeichert.');
}
ed.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'); if (!b) return; const d = b.dataset.do, i = +b.dataset.i;
  if (d === 'close') ed.close();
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
    const f = S.films[i]; if (!f.titel) { toast('Gib zuerst einen Titel ein.'); return; }
    b.disabled = true; toast('Lade Infos …'); const r = await api.tmdb({ q: f.titel, year: f.jahr });
    if (r.error) { toast(r.error === 'key' ? 'Trage zuerst deinen TMDB-Schlüssel in den Einstellungen ein.' : r.error === 'none' ? 'Kein Treffer gefunden.' : 'Keine Verbindung zu TMDB.'); b.disabled = false; return; }
    Object.assign(f, { jahr: r.jahr || f.jahr, beschreibung: r.beschreibung || f.beschreibung, besetzung: r.besetzung || f.besetzung, poster: r.poster || f.poster }); draw(); toast('Infos übernommen.');
  }
  else if (d === 'del') {
    if (!confirmDel) { confirmDel = true; draw(); return; }
    try { await api.deleteSeries(S.id); }
    catch (error) { toast(`Reihe konnte nicht gelöscht werden: ${error.message || error}`); return; }
    await __fm.reload(); ed.close(); __nav('list'); toast('Reihe gelöscht.');
  }
});
ed.addEventListener('click', (e) => { if (e.target === ed) ed.close(); });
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
    if ($('#panel').open) $('#panel').close(); const id = await api.importSeries(); if (!id) return;
    if (id.error) { toast('Diese Datei ist keine gültige Reihe.'); return; }
    await __fm.reload(); __nav('series', id); toast('Reihe importiert. Lege die Filmdateien in deinen Medienordner.'); return;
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
