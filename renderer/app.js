(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const renderMarkdown = (source) => {
    const inline = (value) => {
      const tokens = [];
      const protect = (html) => {
        tokens.push(html);
        return `\u0000${tokens.length - 1}\u0000`;
      };
      let text = esc(value).replace(/`([^`\n]+)`/g, (_, content) => {
        return protect(`<code>${content}</code>`);
      });
      text = text.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/gi, (match, label, href) => {
        let safe = false;
        try { safe = ['http:', 'https:', 'mailto:'].includes(new URL(href.replace(/&amp;/g, '&')).protocol); } catch { }
        return safe ? protect(`<a href="${esc(href.replace(/&amp;/g, '&'))}" target="_blank" rel="noopener noreferrer">${label}</a>`) : match;
      });
      text = text
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, '<strong>$1$2</strong>')
        .replace(/~~(.+?)~~/g, '<del>$1</del>')
        .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
        .replace(/(^|[^_])_([^_\n]+)_([^_]|$)/g, '$1<em>$2</em>$3')
        .replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[Number(index)]);
      return text.replace(/\n/g, '<br>');
    };
    const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    const flushParagraph = () => {
      if (paragraph.length) blocks.push(`<p>${inline(paragraph.join('\n'))}</p>`);
      paragraph = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        flushParagraph();
        const code = [];
        while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
        blocks.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      } else if (!line.trim()) {
        flushParagraph();
      } else if (/^ {0,3}#{1,6}\s+/.test(line)) {
        flushParagraph();
        const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*$/);
        blocks.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      } else if (/^ {0,3}(?:[-*_]\s*){3,}$/.test(line)) {
        flushParagraph(); blocks.push('<hr>');
      } else if (/^ {0,3}>\s?/.test(line)) {
        flushParagraph();
        const quote = [];
        while (i < lines.length && /^ {0,3}>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^ {0,3}>\s?/, ''));
        i--;
        blocks.push(`<blockquote><p>${inline(quote.join('\n'))}</p></blockquote>`);
      } else {
        const item = line.match(/^ {0,3}([-+*]|\d+[.)])\s+(.*)$/);
        if (item) {
          flushParagraph();
          const type = /^\d/.test(item[1]) ? 'ol' : 'ul';
          const items = [`<li>${inline(item[2])}</li>`];
          while (i + 1 < lines.length) {
            const next = lines[i + 1].match(/^ {0,3}([-+*]|\d+[.)])\s+(.*)$/);
            if (!next || (/^\d/.test(next[1]) ? 'ol' : 'ul') !== type) break;
            i++;
            items.push(`<li>${inline(next[2])}</li>`);
          }
          blocks.push(`<${type}>${items.join('')}</${type}>`);
        } else {
          paragraph.push(line);
        }
      }
    }
    flushParagraph();
    return blocks.join('');
  };
  const noteToMarkdown = (root) => {
    const inline = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const tag = node.tagName.toLowerCase(), content = [...node.childNodes].map(inline).join('');
      if (tag === 'br') return '\n';
      if (tag === 'strong' || tag === 'b') return `**${content}**`;
      if (tag === 'em' || tag === 'i') return `*${content}*`;
      if (tag === 'del' || tag === 's') return `~~${content}~~`;
      if (tag === 'code') return `\`${node.textContent}\``;
      if (tag === 'a') {
        const href = node.getAttribute('href') || '';
        return /^https?:\/\/|^mailto:/i.test(href) ? `[${content}](${href})` : content;
      }
      return content;
    };
    const blocks = [...root.childNodes].map((node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.trim() ? node.nodeValue : '';
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const tag = node.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${inline(node).trim()}`;
      if (tag === 'pre') return `\`\`\`\n${node.textContent.replace(/\n$/, '')}\n\`\`\``;
      if (tag === 'blockquote') return inline(node).trim().split('\n').map((line) => `> ${line}`).join('\n');
      if (tag === 'ul' || tag === 'ol') return [...node.children].filter((item) => item.tagName.toLowerCase() === 'li')
        .map((item, index) => `${tag === 'ul' ? '-' : `${index + 1}.`} ${inline(item).trim()}`).join('\n');
      if (tag === 'hr') return '---';
      if (tag === 'p' || tag === 'div') return inline(node).trim();
      return inline(node);
    }).filter(Boolean);
    return blocks.join('\n\n');
  };
  const IC = {
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
    cc: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10.5 10a2 2 0 1 0 0 4M16.5 10a2 2 0 1 0 0 4"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4M5 14v5h14v-5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M5 20h14"/>',
    replay: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4"/>',
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
  document.querySelectorAll('[data-i]').forEach((e) => e.insertAdjacentHTML('afterbegin', ic(e.dataset.i)));
  let LIB = [], CFG = {}, stack = [], cur = { v: 'home' }, storageReadProblem = false, storageWarningShown = false;
  let allStatusFilter = 'all', allTagFilter = '', allSort = 'default';
  const readStoredObject = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '{}');
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
      console.error(`Lokale Daten "${key}" haben ein ungültiges Format.`);
      storageReadProblem = true;
    } catch (error) { console.error(`Lokale Daten "${key}" konnten nicht gelesen werden:`, error); storageReadProblem = true; }
    return {};
  };
  const readStoredArray = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(value)) return value;
      console.error(`Lokale Daten "${key}" haben ein ungültiges Format.`);
      storageReadProblem = true;
    } catch (error) { console.error(`Lokale Daten "${key}" konnten nicht gelesen werden:`, error); storageReadProblem = true; }
    return [];
  };
  let prog = readStoredObject('prog');
  let meta = readStoredObject('meta');
  function reportStorageFailure(key, error) {
    console.error(`Lokale Daten "${key}" konnten nicht gespeichert werden:`, error);
    if (storageWarningShown) return;
    storageWarningShown = true;
    toast('Lokale App-Daten konnten nicht gespeichert werden. Prüfe Speicherplatz und App-Berechtigungen.', 'error');
  }
  const saveLocal = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { reportStorageFailure(key, error); }
  };
  const saveProg = () => saveLocal('prog', prog);
  const saveMeta = () => saveLocal('meta', meta);
  let HAS_WHISPER = false, NEW = [];
  let mvQuery = '', mvResults = [], mvLoading = false, mvError = '', mvTotal = 0, mvOffset = 0, mvSelected = null, mvDownloadActive = false, mvRequest = 0;
  async function checkNew() {
    const ign = readStoredArray('ign');
    const files = (await api.scan()).filter((p) => !ign.includes(p)), g = {};
    for (const p of files) { const parts = p.split(/[\\/]/), d = parts.length > 1 ? parts[0] : ''; (g[d] = g[d] || []).push(p); }
    const nw = Object.entries(g).map(([dir, files]) => ({ dir, files })), changed = JSON.stringify(nw) !== JSON.stringify(NEW); NEW = nw; return changed;
  }
  async function ignoreNew(i) {
    saveLocal('ign', [...readStoredArray('ign'), ...NEW[i].files]);
    await checkNew(); render();
  }
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const all = () => LIB.flatMap((s) => (s.gruppen || []).flatMap((g) => (g.filme || []).map((f) => ({ f, s }))));
  const get = (sid, fid) => all().find((x) => x.s.id === sid && x.f.id === fid);
  const filmKey = (sid, fid) => `${sid}/${fid}`;
  const progressFor = (s, f) => prog[filmKey(s.id, f.id)];
  function migrateProgress() {
    const owners = new Map();
    for (const { s, f } of all()) {
      const owner = owners.get(f.id);
      if (owner) owner.count++;
      else owners.set(f.id, { s, f, count: 1 });
    }
    let changed = false;
    for (const [id, owner] of owners) {
      if (owner.count !== 1 || !Object.prototype.hasOwnProperty.call(prog, id)) continue;
      const key = filmKey(owner.s.id, owner.f.id);
      if (!Object.prototype.hasOwnProperty.call(prog, key)) prog[key] = prog[id];
      delete prog[id]; changed = true;
    }
    if (changed) saveProg();
  }
  const filmTags = (s, f) => (meta[filmKey(s.id, f.id)] || {}).tags || [];
  const parseTags = (value) => {
    const seen = new Set();
    return String(value || '').split(',').map((tag) => tag.trim()).filter((tag) => {
      const key = tag.toLocaleLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key); return true;
    });
  };
  const resumable = (f, s) => { const p = progressFor(s, f); return f.vorhanden && p && p.d && p.t > 10 && p.t < p.d * .95 ? p : null; };

  /* ---------- Bausteine ---------- */
  const poster = (title, url, extra = '') => `<div class="poster"${url ? ` style="background-image:url('${url}')"` : ''}>${url ? '' : `<b>${esc(title)}</b>`}${extra}</div>`;
  const bannerImage = (url) => url ? `<img class="hero-banner" src="${esc(url)}" alt="" aria-hidden="true">` : '';
  const bannerTheme = (s, url) => `data-banner-accent="${s.bannerAccent ? 'true' : 'false'}" data-banner-src="${esc(url || '')}" data-accent-fallback="${esc(s.farbe)}"`;
  const applyGlobalTheme = () => {
    document.documentElement.dataset.theme = ['system', 'dark', 'light'].includes(CFG.theme) ? CFG.theme : 'system';
    document.documentElement.dataset.accent = ['ember', 'ocean', 'violet', 'forest', 'rose'].includes(CFG.accent) ? CFG.accent : 'ember';
  };
  let bannerAccentRequest = 0;
  async function applyBannerAccent() {
    const request = ++bannerAccentRequest, target = $('#view [data-banner-accent="true"]');
    document.documentElement.style.removeProperty('--acc');
    document.documentElement.style.removeProperty('--accH');
    document.documentElement.style.removeProperty('--acc-ink');
    if (!target) return;
    let color = target.dataset.accentFallback;
    if (target.dataset.bannerSrc) {
      try {
        const image = new Image();
        image.src = target.dataset.bannerSrc;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 32; canvas.height = 18;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Canvas ist nicht verfügbar.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
          const high = Math.max(red, green, blue), low = Math.min(red, green, blue);
          if (pixels[i + 3] < 160 || high - low < 24 || high < 40 || low > 225) continue;
          r += red; g += green; b += blue; count++;
        }
        if (count) color = `#${[r, g, b].map((value) => Math.round(value / count).toString(16).padStart(2, '0')).join('')}`;
      } catch (error) {
        console.warn('Akzentfarbe konnte nicht aus dem Banner gelesen werden:', error.message);
      }
    }
    if (request !== bannerAccentRequest || !/^#[\da-f]{6}$/i.test(color || '')) return;
    document.documentElement.style.setProperty('--acc', color);
    document.documentElement.style.setProperty('--accH', `color-mix(in srgb, ${color} 82%, white)`);
    const channels = color.slice(1).match(/.{2}/g).map((value) => parseInt(value, 16) / 255);
    const luminance = channels.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
    document.documentElement.style.setProperty('--acc-ink', luminance > .42 ? '#15202b' : '#fff');
  }
  const card = (f, s) => {
    const p = resumable(f, s), pct = p ? p.t / p.d * 100 : 0;
    return `<button class="card${f.vorhanden ? '' : ' off'}" data-film="${esc(s.id)}|${esc(f.id)}" style="--c:${f.farbe || s.farbe}">
    ${poster(f.titel, f.posterUrl, (f.vorhanden ? '' : '<i>Datei fehlt</i>') + (pct ? `<u style="width:${pct}%"></u>` : ''))}
    <span class="t">${esc(f.titel)}</span><span class="y">${p ? `noch ${Math.max(1, Math.round((p.d - p.t) / 60))} Min.` : esc(f.jahr || '')}</span></button>`;
  };
  const seriesCard = (s) => {
    const fs = all().filter((x) => x.s === s), miss = fs.filter((x) => !x.f.vorhanden).length;
    return `<button class="card" data-series="${esc(s.id)}" style="--c:${s.farbe}">${poster(s.titel, s.coverUrl)}
    <span class="t">${esc(s.titel)}</span><span class="y">${fs.length} ${fs.length === 1 ? 'Film' : 'Filme'}${miss ? `, ${miss} fehlen` : ''}</span></button>`;
  };
  const sect = (title, items) => `<div class="rh"><h2>${esc(title)}</h2></div><div class="rail"><div class="track">${items}</div><button class="rb l" data-rail="-1" aria-label="Zurück">${ic('back')}</button><button class="rb r" data-rail="1" aria-label="Weiter">${ic('next')}</button></div>`;
  const gsect = (title, items, n) => `<h2>${esc(title)}${n != null ? `<small>${n}</small>` : ''}</h2><div class="grid">${items}</div>`;

  /* ---------- Ansichten ---------- */
  const stars = (r) => [1, 2, 3, 4, 5].map((n) => `<button class="star${n <= r ? ' on' : ''}" data-star="${n}" aria-label="${n} ${n === 1 ? 'Stern' : 'Sterne'}">${ic('star')}</button>`).join('');
  const mine = (sid, fid, watchlisted) => {
    const m = meta[filmKey(sid, fid)] || {}, formatted = renderMarkdown(m.n);
    return `<aside class="mine" data-mk="${esc(sid)}/${esc(fid)}" aria-label="Deine Filmdaten">
      <div class="mine-head"><div><span class="personal-label">Deine Bewertung</span><div class="stars" role="group" aria-label="Deine Bewertung">${stars(m.r || 0)}</div></div>
        <button class="btn sm${watchlisted ? ' watchlisted' : ''}" data-act="watchlist" data-k="${esc(sid)}|${esc(fid)}" aria-pressed="${watchlisted}">${ic(watchlisted ? 'x' : 'plus')}${watchlisted ? 'Auf Watchlist' : 'Watchlist'}</button></div>
      <label class="fld"><span>Schlagwörter</span><input id="film-tags" maxlength="500" value="${esc((m.tags || []).join(', '))}" placeholder="z. B. Drama, Lieblingsfilm"></label>
      <div class="fld"><span>Deine Notizen</span><div class="note-box"><div class="note-toolbar" role="toolbar" aria-label="Notizen formatieren"><button type="button" data-note-command="bold" aria-label="Fett" title="Fett (Strg+B)"><b>B</b></button><button type="button" data-note-command="italic" aria-label="Kursiv" title="Kursiv (Strg+I)"><i>I</i></button><button type="button" data-note-command="heading" aria-label="Überschrift" title="Überschrift">H</button><button type="button" data-note-command="list" aria-label="Liste" title="Liste">• Liste</button><button type="button" data-note-command="quote" aria-label="Zitat" title="Zitat">❞</button><button type="button" data-note-command="code" aria-label="Code" title="Code">&lt;/&gt;</button></div><div id="note" class="note-edit" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Deine Notizen in Markdown" data-placeholder="Gedanken, Szenen, Zitate">${formatted}</div></div></div>
    </aside>`;
  };
  const newBar = () => NEW.map((g, i) => `<div class="bar"><span><b>${g.files.length} neue ${g.files.length === 1 ? 'Datei' : 'Dateien'}</b> in ${g.dir ? '„' + esc(g.dir) + '“' : 'deinem Medienordner'} gefunden</span><span><button class="btn sm pri" data-newgrp="${i}">Hinzufügen</button> <button class="btn sm ghost" data-ign="${i}">Ignorieren</button></span></div>`).join('');
  const emptyLibrary = () => `<div class="empty-library"><h1>Noch keine Reihen</h1><p class="sub">Erstelle eine Reihe oder importiere eine vorhandene Datei.</p><div class="acts"><button class="btn pri" data-act="new">${ic('plus')}Neue Reihe erstellen</button><button class="btn" data-act="import">Reihe importieren</button></div></div>`;
  const heroFilm = (f, s) => {
    const p = resumable(f, s), k = `${esc(s.id)}|${esc(f.id)}`, banner = f.bannerUrl || s.bannerUrl;
    return `<section class="hero${banner ? ' has-banner' : ''}" ${bannerTheme(s, banner)} style="--c:${f.farbe || s.farbe}">${banner ? bannerImage(banner) : f.posterUrl ? `<div class="hbg" style="background-image:url('${f.posterUrl}')"></div>` : ''}<div class="hin pad"><div class="htx"><h1>${esc(f.titel)}</h1><p class="meta">${esc([f.jahr, s.titel].filter(Boolean).join(', '))}</p><p class="hd">${esc(f.beschreibung || '')}</p>
  <div class="acts"><button class="btn pri lg" data-play="${k}|${p ? 'resume' : 'start'}">${ic('play')}${p ? 'Fortsetzen bei ' + fmt(p.t) : 'Jetzt ansehen'}</button><button class="btn ghost lg" data-film="${k}">Mehr Infos</button></div></div>${poster(f.titel, f.posterUrl)}</div></section><!--/hero-->`;
  };
  const vHome = () => {
    const cont = all().filter(({ f, s }) => resumable(f, s)).sort((a, b) => progressFor(b.s, b.f).ts - progressFor(a.s, a.f).ts);
    const hf = cont[0] || all().find(({ f }) => f.vorhanden);
    return (hf ? heroFilm(hf.f, hf.s) : '') + newBar() + (cont.length ? sect('Weiter ansehen', cont.map(({ f, s }) => card(f, s)).join('')) : '') +
      (LIB.length ? sect('Reihen', LIB.map(seriesCard).join('')) : emptyLibrary());
  };
  const vList = () => LIB.length ? `<header class="head lh"><h1>Reihen</h1><button class="btn" data-act="import">Reihe importieren</button></header><div class="grid">${LIB.map(seriesCard).join('')}</div>` : emptyLibrary();
  const vSeries = (id) => {
    const s = LIB.find((x) => x.id === id); if (!s) return vHome();
    return `<section class="hero short${s.bannerUrl ? ' has-banner' : ''}" ${bannerTheme(s, s.bannerUrl)} style="--c:${s.farbe}">${bannerImage(s.bannerUrl)}<div class="hin pad"><div class="htx"><h1>${esc(s.titel)}</h1>${s.untertitel ? `<p class="meta">${esc(s.untertitel)}</p>` : ''}${s.beschreibung ? `<p class="hd">${esc(s.beschreibung)}</p>` : ''}<div class="acts"><button class="btn ghost" data-act="edit" data-id="${esc(s.id)}">${ic('edit')}Reihe bearbeiten</button><button class="btn ghost" data-act="export" data-id="${esc(s.id)}">${ic('share')}Reihe teilen</button></div></div></div></section><!--/hero-->` +
      (s.gruppen || []).map((g) => sect(g.titel, (g.filme || []).map((f) => card(f, s)).join(''), (g.filme || []).length)).join('');
  };
  const vFilm = (sid, fid) => {
    const r = get(sid, fid); if (!r) return vHome(); const { f, s } = r, p = resumable(f, s), k = `${esc(sid)}|${esc(fid)}`;
    const banner = f.bannerUrl || s.bannerUrl;
    const watchlisted = !!(meta[filmKey(sid, fid)] || {}).watchlist;
    const facts = [['Jahr', f.jahr], ['Besetzung', f.besetzung], ['Reihe', s.titel]].filter((x) => x[1]).map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
    const backButton = stack.length ? '<button class="crumb" data-act="back">Zurück</button>' : '';
    return `${banner ? `<section class="hero film-banner has-banner" ${bannerTheme(s, banner)} style="--c:${f.farbe || s.farbe}">${bannerImage(banner)}</section><!--/hero-->` : ''}<div class="detail" ${bannerTheme(s, banner)} style="--c:${f.farbe || s.farbe}">${poster(f.titel, f.posterUrl)}
  <div class="film-info"><div class="film-crumbs">${backButton}<button class="crumb" data-series="${esc(sid)}">${ic('back').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')} ${esc(s.titel)}</button></div>
  <h1>${esc(f.titel)}</h1><dl>${facts}</dl><p class="desc">${esc(f.beschreibung || '')}</p>
  <div class="acts">${!f.vorhanden ? `<button class="btn pri" disabled>${ic('play')}Abspielen</button>` : p
        ? `<button class="btn pri" data-play="${k}|resume">${ic('play')}Fortsetzen bei ${fmt(p.t)}</button><button class="btn" data-play="${k}|start">${ic('replay')}Von vorn</button>`
        : `<button class="btn pri" data-play="${k}|start">${ic('play')}Abspielen</button>`}${f.vorhanden && f.untertitelVorhanden
          ? `<div class="subtitle-actions"><span class="subtitle-available">${ic('cc')}Untertitel verfügbar</span>${HAS_WHISPER ? `<details class="subtitle-menu"><summary class="subtitle-chevron" aria-label="Untertitel neu erzeugen" title="Untertiteloptionen">${ic('chevron')}</summary><div class="subtitle-menu-content"><button class="btn" data-act="gensubs" data-k="${k}">${ic('replay')}Untertitel neu erzeugen</button></div></details>` : ''}</div>`
          : f.vorhanden && HAS_WHISPER ? `<button class="btn" data-act="gensubs" data-k="${k}">${ic('cc')}Untertitel erzeugen</button>` : ''}</div>
  ${f.vorhanden ? '' : `<p class="warn">Die Datei fehlt. Erwartet wird <code>${esc(f.erwartet)}</code>. Lege den Film dort ab oder wähle in den Einstellungen einen anderen Medienordner.</p>`}</div>${mine(sid, fid, watchlisted)}</div>`;
  };
  const vWatchlist = () => {
    const films = all().filter(({ s, f }) => (meta[filmKey(s.id, f.id)] || {}).watchlist);
    return `<header class="head"><h1>Watchlist</h1><p class="sub">${films.length} ${films.length === 1 ? 'Film vorgemerkt' : 'Filme vorgemerkt'}</p></header>` +
      (films.length ? `<div class="grid">${films.map(({ f, s }) => card(f, s)).join('')}</div>` : '<p class="empty">Noch keine Filme vorgemerkt. Füge Filme auf ihrer Filmseite zur Watchlist hinzu.</p>');
  };
  const mvDate = (timestamp) => timestamp ? new Date(timestamp * 1000).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'Datum unbekannt';
  const mvDuration = (seconds) => seconds ? `${Math.floor(seconds / 60)} Min.` : '';
  const mvSize = (bytes) => !bytes ? '' : bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
  const mvResult = (item, index) => {
    const canDownload = Object.values(item.qualities || {}).some(Boolean);
    const metaLine = [item.channel, item.topic, mvDate(item.timestamp), mvDuration(item.duration), mvSize(item.size)].filter(Boolean).join(' · ');
    return `<article class="mv-result"><div class="mv-result-head"><div><p class="mv-meta">${esc(metaLine)}</p><h2>${esc(item.title)}</h2></div>
      <button class="btn pri" data-act="mv-download" data-index="${index}" ${canDownload ? '' : 'disabled'}>${ic('download')}${canDownload ? 'Herunterladen' : 'Kein direkter Download'}</button></div>
      ${item.description ? `<p class="mv-description">${esc(item.description)}</p>` : ''}
      ${canDownload ? '' : '<p class="mv-unavailable">Dieser Treffer ist kein direkter Videodownload (zum Beispiel ein HLS-Stream) und kann hier noch nicht gespeichert werden.</p>'}</article>`;
  };
  const vMediathek = () => `<header class="head"><h1>Mediathek</h1><p class="sub">Öffentliche Beiträge suchen und direkt in deine Filmothek übernehmen.</p></header>
    <form id="mv-search" class="mv-search"><input id="mv-query" type="search" maxlength="200" value="${esc(mvQuery)}" placeholder="Titel, Thema, Sender oder Beschreibung" aria-label="MediathekViewWeb durchsuchen">
      <button class="btn pri" type="submit" ${mvLoading ? 'disabled' : ''}>${ic('search')}${mvLoading ? 'Suche …' : 'Suchen'}</button></form>
    <p class="mv-help">Durchsucht Titel, Thema, Sender und Beschreibung. Treffer werden nach Aktualität sortiert.</p>
    ${mvError ? `<p class="mv-error" role="alert">${esc(mvError)}</p>` : ''}
    ${mvLoading && !mvResults.length ? '<p class="empty">Suche läuft …</p>' : ''}
    ${mvResults.length ? `<div class="mv-results"><p class="mv-count">${mvTotal.toLocaleString('de-DE')} Treffer · Seite ${Math.floor(mvOffset / 30) + 1}</p>${mvResults.map(mvResult).join('')}</div>
      <div class="mv-pagination"><button class="btn" data-act="mv-page" data-offset="${Math.max(0, mvOffset - 30)}" ${mvOffset === 0 || mvLoading ? 'disabled' : ''}>Zurück</button><button class="btn" data-act="mv-page" data-offset="${mvOffset + 30}" ${mvOffset + mvResults.length >= mvTotal || mvLoading ? 'disabled' : ''}>Weitere Treffer</button></div>`
      : !mvLoading && mvQuery && !mvError ? '<p class="empty">Keine passenden Beiträge gefunden.</p>' : !mvQuery ? '<p class="empty">Gib einen Suchbegriff ein, um Beiträge zu finden.</p>' : ''}`;
  const vAll = () => {
    const films = all();
    const tags = [...new Set(films.flatMap(({ f, s }) => filmTags(s, f)))].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
    if (allTagFilter && !tags.includes(allTagFilter)) allTagFilter = '';
    const filtered = films.map((entry, index) => ({ ...entry, index })).filter(({ f, s }) => {
      const info = meta[filmKey(s.id, f.id)] || {};
      const matchesStatus = allStatusFilter === 'available' ? f.vorhanden
        : allStatusFilter === 'missing' ? !f.vorhanden
          : allStatusFilter === 'watchlist' ? !!info.watchlist : true;
      const matchesTag = !allTagFilter || filmTags(s, f).some((tag) => tag.toLocaleLowerCase() === allTagFilter.toLocaleLowerCase());
      return matchesStatus && matchesTag;
    }).sort((a, b) => {
      const compare = (left, right) => String(left || '').localeCompare(String(right || ''), 'de', { numeric: true, sensitivity: 'base' });
      if (allSort === 'title-asc') return compare(a.f.titel, b.f.titel) || a.index - b.index;
      if (allSort === 'title-desc') return compare(b.f.titel, a.f.titel) || a.index - b.index;
      if (allSort === 'series') return compare(a.s.titel, b.s.titel) || compare(a.f.titel, b.f.titel) || a.index - b.index;
      if (allSort === 'year-asc' || allSort === 'year-desc') {
        const year = (value) => {
          const match = String(value || '').match(/\d{4}/);
          return match ? Number(match[0]) : null;
        };
        const first = year(a.f.jahr), second = year(b.f.jahr);
        if (first === null || second === null) return first === second ? a.index - b.index : first === null ? 1 : -1;
        return (allSort === 'year-asc' ? first - second : second - first) || a.index - b.index;
      }
      return a.index - b.index;
    });
    const statusOptions = [
      ['all', 'Alle Status'],
      ['available', 'Datei vorhanden'],
      ['missing', 'Datei fehlt'],
      ['watchlist', 'Auf der Watchlist'],
    ];
    const controls = `<div class="all-controls" role="group" aria-label="Filme filtern und sortieren">
      <label class="all-control"><span>Status</span><select id="all-status">${statusOptions.map(([value, label]) => `<option value="${value}"${allStatusFilter === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      <label class="all-control"><span>Schlagwort</span><select id="all-tag"><option value="">Alle Schlagwörter</option>${tags.map((tag) => `<option value="${esc(tag)}"${allTagFilter === tag ? ' selected' : ''}>${esc(tag)}</option>`).join('')}</select></label>
      <label class="all-control"><span>Sortieren nach</span><select id="all-sort">
        <option value="default"${allSort === 'default' ? ' selected' : ''}>Bibliotheksreihenfolge</option>
        <option value="title-asc"${allSort === 'title-asc' ? ' selected' : ''}>Titel (A–Z)</option>
        <option value="title-desc"${allSort === 'title-desc' ? ' selected' : ''}>Titel (Z–A)</option>
        <option value="year-desc"${allSort === 'year-desc' ? ' selected' : ''}>Erscheinungsjahr (neueste zuerst)</option>
        <option value="year-asc"${allSort === 'year-asc' ? ' selected' : ''}>Erscheinungsjahr (älteste zuerst)</option>
        <option value="series"${allSort === 'series' ? ' selected' : ''}>Reihe (A–Z)</option>
      </select></label>
      <button class="btn sm" data-act="all-reset" ${allStatusFilter === 'all' && !allTagFilter && allSort === 'default' ? 'disabled' : ''}>Zurücksetzen</button>
    </div>`;
    const results = filtered.length
      ? `<div class="all-films-grid grid">${filtered.map(({ f, s }) => `<div class="all-film-entry">${card(f, s)}<span class="all-film-series">${esc(s.titel)}</span></div>`).join('')}</div>`
      : films.length
        ? '<p class="empty">Keine Filme für diese Filter. <button class="link-button" data-act="all-reset">Filter zurücksetzen</button></p>'
        : '<p class="empty">Noch keine Filme.</p>';
    return `<header class="head"><h1>Alle Filme</h1><p class="sub" aria-live="polite">${filtered.length} von ${films.length} Filmen</p></header>${controls}${results}`;
  };
  const vSearch = (q) => {
    const t = q.toLowerCase().trim();
    const fs = all().filter(({ f, s }) => [f.titel, f.jahr, f.besetzung, f.beschreibung, s.titel, filmTags(s, f).join(' ')].join(' ').toLowerCase().includes(t));
    const ss = LIB.filter((s) => (s.titel + ' ' + (s.untertitel || '')).toLowerCase().includes(t));
    return `<header class="head"><h1>Suche</h1><p class="sub">${fs.length + ss.length} Treffer für „${esc(q)}“</p></header>` +
      (ss.length ? gsect('Reihen', ss.map(seriesCard).join('')) : '') + (fs.length ? gsect('Filme', fs.map(({ f, s }) => card(f, s)).join('')) : '') +
      (!ss.length && !fs.length ? '<p class="empty">Nichts gefunden. Probiere einen Titel, ein Jahr oder einen Namen aus der Besetzung.</p>' : '');
  };
  function render() {
    const v = cur.v;
    const body = v === 'series' ? vSeries(cur.a) : v === 'film' ? vFilm(cur.a, cur.b) : v === 'all' ? vAll() : v === 'list' ? vList() : v === 'watchlist' ? vWatchlist() : v === 'mediathek' ? vMediathek() : v === 'search' ? vSearch(cur.a) : vHome();
    const hi = body.indexOf('<!--/hero-->'), hero = hi < 0 ? '' : body.slice(0, hi), rest = hi < 0 ? body : body.slice(hi + 12);
    $('#view').innerHTML = hero + `<div class="pad body">${rest}</div>`;
    applyBannerAccent();
    $('#view').scrollTop = 0;
    const activeView = v === 'film' ? stack[stack.length - 1]?.v : v;
    const on = activeView === 'series' ? 'list' : activeView === 'search' ? '' : activeView;
    document.querySelectorAll('#top nav button').forEach((b) => b.classList.toggle('on', b.dataset.n === on));
    if (v !== 'search') $('#q').value = '';
  }

  /* ---------- Navigation ---------- */
  const nav = (v, a, b) => { stack.push(cur); cur = { v, a, b }; render(); };
  const home = () => { stack = []; cur = { v: 'home' }; render(); };
  function back() {
    if ($('#panel').open) { $('#panel').close(); return; }
    if (!$('#player').hidden) { closePlayer(); return; }
    if (stack.length) { cur = stack.pop(); render(); }
  }
  function toast(t, kind = '', duration = 4500) {
    const e = $('#toast'); e.textContent = t; e.dataset.kind = kind; e.hidden = false;
    if (e.showPopover && !e.matches(':popover-open')) e.showPopover();
    clearTimeout(toast.t);
    if (duration > 0) toast.t = setTimeout(() => {
      if (e.hidePopover && e.matches(':popover-open')) e.hidePopover();
      e.hidden = true;
    }, duration);
  }
  window.toast = toast;
  async function searchMediathek(query = mvQuery, offset = 0) {
    mvQuery = String(query || '').trim();
    if (!mvQuery) { mvError = 'Gib zuerst einen Suchbegriff ein.'; render(); return; }
    const request = ++mvRequest;
    mvLoading = true; mvError = ''; mvResults = []; mvOffset = offset; render();
    try {
      const result = await api.mediathekSearch(mvQuery, offset);
      if (!result.ok) throw new Error(result.error);
      if (request !== mvRequest) return;
      mvResults = result.results; mvTotal = result.total; mvOffset = result.offset;
    } catch (error) {
      if (request !== mvRequest) return;
      mvError = error.message || 'Die Mediathek-Suche ist fehlgeschlagen.';
    } finally {
      if (request === mvRequest) {
        mvLoading = false;
        if (cur.v === 'mediathek') render();
      }
    }
  }
  function openMediathekDownload(index) {
    mvSelected = mvResults[index];
    if (!mvSelected) return;
    const qualityNames = [['hd', 'Hohe Qualität'], ['standard', 'Standardqualität'], ['low', 'Niedrige Qualität']]
      .filter(([key]) => mvSelected.qualities[key]);
    if (!qualityNames.length) { toast('Für diesen Beitrag gibt es keinen direkten Videodownload.', 'error'); return; }
    const dialog = $('#mediathek-dialog');
    dialog.innerHTML = `<form id="mediathek-save-form"><div class="ph"><h3>Film herunterladen</h3></div>
      <div class="mv-dialog-body"><label class="fld"><span>Filmtitel</span><input id="mv-film-title" maxlength="200" required value="${esc(mvSelected.title)}"></label>
        <label class="fld"><span>In dieser Reihe speichern</span><input id="mv-series-title" maxlength="120" required value="${esc(mvSelected.topic || mvSelected.channel || 'Mediathek')}"></label>
        <label class="fld"><span>Videoqualität</span><select id="mv-quality">${qualityNames.map(([key, name]) => `<option value="${key}"${key === 'hd' || (!mvSelected.qualities.hd && key === 'standard') ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
        <p class="mv-dialog-help">Im nächsten Schritt wählst du einen Speicherort innerhalb deines Filmothek-Medienordners.</p></div>
      <section id="mediathek-download-status" class="mv-download-status" role="status" aria-live="polite" aria-atomic="true" hidden>
        <div class="substatus-head"><strong id="mediathek-download-text">Download wird vorbereitet …</strong><span id="mediathek-download-detail"></span><button class="btn danger sm" id="mediathek-download-cancel" type="button">Abbrechen</button></div>
        <progress id="mediathek-download-progress" max="100"></progress>
      </section>
      <div class="pf"><button class="btn" type="button" data-act="mv-close-dialog">Abbrechen</button><button class="btn pri" id="mv-download-submit" type="submit">Speicherort wählen</button></div></form>`;
    if (!dialog.open) dialog.showModal();
    $('#mv-film-title').focus();
    $('#mv-film-title').select();
  }
  async function startMediathekDownload() {
    if (!mvSelected || mvDownloadActive) return;
    const title = $('#mv-film-title').value.trim(), seriesTitle = $('#mv-series-title').value.trim(), quality = $('#mv-quality').value;
    if (!title || !seriesTitle) { toast('Filmtitel und Reihenname dürfen nicht leer sein.', 'error'); return; }
    mvDownloadActive = true;
    const status = $('#mediathek-download-status'), submit = $('#mv-download-submit');
    status.hidden = false; $('#mediathek-download-text').textContent = 'Speicherort auswählen …';
    $('#mediathek-download-detail').textContent = ''; $('#mediathek-download-progress').removeAttribute('value');
    $('#mediathek-download-cancel').disabled = false; submit.disabled = true;
    $('#mediathek-dialog [data-act="mv-close-dialog"]').disabled = true;
    let result;
    try { result = await api.downloadMediathek({ id: mvSelected.id, quality, title, seriesTitle }); }
    catch (error) { result = { ok: false, error: error.message }; }
    mvDownloadActive = false;
    if (result.ok) {
      status.hidden = true;
      $('#mediathek-dialog').close(); mvSelected = null;
      toast(`„${title}“ wurde heruntergeladen und zur Filmothek hinzugefügt.`, 'success');
      await __fm.reload(); nav('film', result.seriesId, result.filmId);
    } else if (result.cancelled) {
      status.hidden = false; status.removeAttribute('data-kind');
      $('#mediathek-download-text').textContent = 'Download abgebrochen.';
      $('#mediathek-download-detail').textContent = '';
      $('#mediathek-download-progress').removeAttribute('value');
      $('#mediathek-download-cancel').disabled = true;
      submit.disabled = false;
      $('#mediathek-dialog [data-act="mv-close-dialog"]').disabled = false;
    } else {
      status.hidden = false; status.dataset.kind = 'error';
      $('#mediathek-download-text').textContent = 'Download fehlgeschlagen.';
      $('#mediathek-download-detail').textContent = result.error || 'Bitte versuche es erneut.';
      $('#mediathek-download-cancel').disabled = true;
      submit.disabled = false;
      $('#mediathek-dialog [data-act="mv-close-dialog"]').disabled = false;
    }
  }
  api.onMediathekDownloadProgress(({ phase, received, total, percent }) => {
    const status = $('#mediathek-download-status'), progress = $('#mediathek-download-progress');
    status.hidden = false; status.removeAttribute('data-kind');
    $('#mediathek-download-text').textContent = phase === 'connecting'
      ? 'Videoserver wird kontaktiert …'
      : phase === 'finalizing' ? 'Download abgeschlossen – Film wird hinzugefügt …' : 'Film wird heruntergeladen …';
    if (phase === 'finalizing') progress.value = 100;
    else if (percent == null) progress.removeAttribute('value');
    else progress.value = percent;
    const bytes = mvSize(received) || '0 MB';
    $('#mediathek-download-detail').textContent = `${bytes}${total ? ` / ${mvSize(total)}` : phase === 'downloading' ? ' geladen' : ''}${percent == null ? '' : ` · ${percent}%`}`;
  });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest?.('#mediathek-download-cancel');
    if (!button) return;
    button.disabled = true;
    $('#mediathek-download-text').textContent = 'Abbruch läuft …';
    try { await api.cancelMediathekDownload(); }
    catch (error) {
      $('#mediathek-download-status').dataset.kind = 'error';
      $('#mediathek-download-text').textContent = 'Abbruch fehlgeschlagen.';
      $('#mediathek-download-detail').textContent = error.message;
      button.disabled = false;
    }
  });
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'mv-search') {
      event.preventDefault(); searchMediathek($('#mv-query').value);
    } else if (event.target.id === 'mediathek-save-form') {
      event.preventDefault(); startMediathekDownload();
    }
  });
  $('#mediathek-dialog').addEventListener('click', (event) => {
    if (event.target === $('#mediathek-dialog') && !mvDownloadActive) $('#mediathek-dialog').close();
  });
  $('#mediathek-dialog').addEventListener('cancel', (event) => {
    if (mvDownloadActive) event.preventDefault();
  });

  /* ---------- Player ---------- */
  const tv = document.createElement('video'); tv.muted = true; tv.preload = 'auto';
  let subUrl = null;
  async function loadSubs(f) {
    vid.querySelectorAll('track').forEach((t) => t.remove()); if (subUrl) URL.revokeObjectURL(subUrl); subUrl = null; $('#pcc').hidden = true; $('#pcc').classList.remove('on');
    const v = await api.subs(f.pfad); if (!v || playing !== f) return;
    subUrl = URL.createObjectURL(new Blob([v], { type: 'text/vtt' }));
    const t = document.createElement('track'); t.kind = 'subtitles'; t.label = 'Untertitel'; t.src = subUrl; vid.appendChild(t); t.track.mode = 'hidden'; $('#pcc').hidden = false;
  }
  const vid = $('#vid'), pl = $('#player'); let playing = null, playingSeries = null, lastSave = 0, hideT;
  const setPP = () => { $('#pp').innerHTML = ic(vid.paused ? 'play' : 'pause'); };
  function save() {
    if (!playing || !vid.duration) return;
    const key = filmKey(playingSeries.id, playing.id);
    if (vid.currentTime > vid.duration * .95) delete prog[key]; else prog[key] = { t: vid.currentTime, d: vid.duration, ts: Date.now() };
    saveProg();
  }
  async function external(f) {
    const r = await api.playExternal(f.pfad);
    toast(r.ok ? `Geöffnet in ${r.player}.` : 'Kein Player gefunden. Installiere mpv oder VLC.');
  }
  async function playFilm(sid, fid, how) {
    const r = get(sid, fid); if (!r || !r.f.vorhanden) return; const f = r.f;
    const ext = (f.pfad.split('.').pop() || '').toLowerCase();
    if (!['mp4', 'm4v', 'webm', 'ogv'].includes(ext) || CFG.player === 'extern') {
      if (!pl.hidden) closePlayer(true);
      external(f); return;
    }
    playing = f; playingSeries = r.s; $('#nextup').hidden = true; pl.hidden = false; $('#ptitle').textContent = f.titel; vid.src = f.url;
    const p = progressFor(r.s, f);
    vid.onloadedmetadata = () => { if (how === 'resume' && p) vid.currentTime = p.t; vid.play(); };
    vid.onerror = () => { closePlayer(true); external(f); };
    loadSubs(f); await api.fullscreen(true); showUi();
  }
  function closePlayer(silent) {
    tv.removeAttribute('src'); $('#thumb').hidden = true; $('#nextup').hidden = true; save(); vid.pause(); vid.removeAttribute('src'); vid.load(); pl.hidden = true; playing = null; playingSeries = null; api.fullscreen(false);
    if (!silent) render();
  }
  function nextInSeries(f) {
    const films = (playingSeries?.gruppen || []).flatMap((g) => g.filme || []);
    const index = films.findIndex((item) => item.id === f.id);
    return index < 0 ? null : films.slice(index + 1).find((item) => item.vorhanden) || null;
  }
  function showUi() { pl.classList.remove('idle'); clearTimeout(hideT); hideT = setTimeout(() => { if (!vid.paused) pl.classList.add('idle'); }, 2800); }
  const toggle = () => (vid.paused ? vid.play() : vid.pause());
  pl.addEventListener('mousemove', showUi);
  vid.addEventListener('timeupdate', () => {
    const v = vid.duration ? vid.currentTime / vid.duration * 1000 : 0;
    $('#seek').value = v; $('#seek').style.setProperty('--v', v / 10 + '%');
    $('#tm').textContent = fmt(vid.currentTime) + ' / ' + fmt(vid.duration);
    if (Date.now() - lastSave > 5000) { lastSave = Date.now(); save(); }
  });
  vid.addEventListener('ended', () => {
    if (!playing) return;
    const next = nextInSeries(playing);
    delete prog[filmKey(playingSeries.id, playing.id)]; saveProg();
    if (!next) { closePlayer(); return; }
    $('#nextup-title').textContent = next.titel;
    $('#nextup-series').textContent = `Weiter in „${playingSeries.titel}“`;
    const button = $('#nextup-play');
    button.dataset.play = `${playingSeries.id}|${next.id}|start`;
    button.textContent = `${next.titel} ansehen`;
    $('#nextup').hidden = false;
    button.focus();
  });
  vid.addEventListener('click', toggle);
  vid.addEventListener('play', () => { setPP(); showUi(); }); vid.addEventListener('pause', () => { setPP(); showUi(); });
  $('#pp').onclick = toggle; $('#pb').onclick = () => closePlayer(); $('#pf').onclick = () => api.fullscreen();
  $('#seek').oninput = (e) => { if (vid.duration) vid.currentTime = e.target.value / 1000 * vid.duration; };
  setPP();
  $('#pcc').onclick = () => { const t = vid.querySelector('track'); if (!t) return; const on = t.track.mode !== 'showing'; t.track.mode = on ? 'showing' : 'hidden'; $('#pcc').classList.toggle('on', on); };
  $('#seek').addEventListener('mousemove', (e) => {
    if (!vid.duration) return; const r = e.currentTarget.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), t = x * vid.duration, th = $('#thumb');
    th.hidden = false; th.style.left = Math.min(r.width - 96, Math.max(96, x * r.width)) + 'px'; $('#thumb span').textContent = fmt(t);
    if (tv.src !== vid.src) tv.src = vid.src; tv.currentTime = t;
  });
  tv.addEventListener('seeked', () => { const c = $('#thumb canvas'); c.getContext('2d').drawImage(tv, 0, 0, c.width, c.height); });
  $('#seek').addEventListener('mouseleave', () => { $('#thumb').hidden = true; });

  /* ---------- Einstellungen ---------- */
  function panel() {
    const pr = CFG.player || 'auto';
    const theme = ['system', 'dark', 'light'].includes(CFG.theme) ? CFG.theme : 'system';
    const accent = ['ember', 'ocean', 'violet', 'forest', 'rose'].includes(CFG.accent) ? CFG.accent : 'ember';
    $('#panel').innerHTML = `<div class="ph"><h3>Einstellungen</h3></div>
  <div class="set"><div><b>Darstellung</b><p>System übernimmt den Hell- oder Dunkelmodus deines Betriebssystems.</p></div><select id="s-theme" aria-label="Globale Darstellung"><option value="system"${theme === 'system' ? ' selected' : ''}>System</option><option value="dark"${theme === 'dark' ? ' selected' : ''}>Dunkel</option><option value="light"${theme === 'light' ? ' selected' : ''}>Hell</option></select></div>
  <div class="set"><div><b>Akzentfarbe</b><p>Bannerfarben können diese globale Farbe auf Reihen- und Filmseiten überschreiben.</p></div><select id="s-accent" aria-label="Globale Akzentfarbe"><option value="ember"${accent === 'ember' ? ' selected' : ''}>Mandarine</option><option value="ocean"${accent === 'ocean' ? ' selected' : ''}>Ozean</option><option value="violet"${accent === 'violet' ? ' selected' : ''}>Violett</option><option value="forest"${accent === 'forest' ? ' selected' : ''}>Wald</option><option value="rose"${accent === 'rose' ? ' selected' : ''}>Rosé</option></select></div>
  <div class="set"><b>Medienordner</b><button class="btn" id="s-dir">${ic('folder')}Ändern</button><p>Hier liegen deine Filme.</p><code>${esc(CFG.mediaRoot)}</code></div>
  <div class="set"><b>Wiedergabe</b><div class="seg"><button data-pl="auto" aria-pressed="${pr === 'auto'}">Eingebaut</button><button data-pl="extern" aria-pressed="${pr === 'extern'}">mpv / VLC</button></div><p>MP4 und WebM laufen im Fenster, andere Formate öffnen in mpv oder VLC.</p></div>
  <div class="set"><b>Eigene Reihen</b><button class="btn" id="s-ser">${ic('folder')}Ordner öffnen</button><p>Neue Reihen sind JSON-Dateien, Vorlage siehe <code>_vorlage.json</code>.</p></div>
  <div class="set"><b>Filmdaten (TMDB)</b><input id="s-key" class="in" type="password" placeholder="API-Schlüssel oder Read Access Token" value="${esc(CFG.tmdbKey || '')}"><p>Im Reihen-Editor kannst du Infos sowie fehlende Plakate und Banner laden. Kostenloser Schlüssel unter themoviedb.org. Diese App nutzt die TMDB-API, wird aber von TMDB nicht unterstützt oder zertifiziert.</p></div>
  <div class="set"><b>Automatische Untertitel</b><span class="stat">${HAS_WHISPER ? 'Bereit' : 'Nicht installiert'}</span><p>${HAS_WHISPER ? 'Whisper erzeugt Untertitel aus der Tonspur. Starte sie auf der Filmseite.' : 'Installiere Whisper (<code>pip install openai-whisper</code>, braucht ffmpeg), dann erscheint auf der Filmseite ein Button.'}</p></div>
  <div class="set"><b>Reihe importieren</b><button class="btn" data-act="import">Datei wählen</button><p>Reihen von Freunden, ohne Filmdateien.</p></div>
  <div class="pf"><button class="btn pri" id="s-ok">Fertig</button></div>`;
    $('#s-dir').onclick = async () => { const d = await api.pickFolder(); if (d) { CFG = await api.setCfg({ mediaRoot: d }); LIB = await api.lib(); panel(); render(); } };
    $('#panel').querySelectorAll('[data-pl]').forEach((b) => (b.onclick = async () => { CFG = await api.setCfg({ player: b.dataset.pl }); panel(); }));
    $('#s-theme').onchange = async (e) => { CFG = await api.setCfg({ theme: e.target.value }); applyGlobalTheme(); };
    $('#s-accent').onchange = async (e) => { CFG = await api.setCfg({ accent: e.target.value }); applyGlobalTheme(); render(); };
    $('#s-ser').onclick = () => api.openUserSeries();
    $('#s-key').onchange = async (e) => {
      try { CFG = await api.setCfg({ tmdbKey: e.target.value.trim() }); toast('TMDB-Einstellung gespeichert.', 'success'); }
      catch (error) {
        console.error('TMDB-Einstellung konnte nicht gespeichert werden:', error);
        toast(`TMDB-Einstellung konnte nicht gespeichert werden: ${error.message || error}`, 'error');
      }
    };
    $('#s-ok').onclick = () => $('#panel').close();
    if (!$('#panel').open) $('#panel').showModal();
    $('#s-ok').focus();
  }

  /* ---------- Eingaben ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-series],[data-film],[data-act],[data-play]'); if (!b) return;
    if (b.dataset.series) nav('series', b.dataset.series);
    else if (b.dataset.film) { const [s, f] = b.dataset.film.split('|'); nav('film', s, f); }
    else if (b.dataset.play) { const [s, f, how] = b.dataset.play.split('|'); playFilm(s, f, how); }
    else if (b.dataset.act === 'back') back();
    else if (b.dataset.act === 'home') home();
    else if (b.dataset.act === 'all-reset') {
      allStatusFilter = 'all'; allTagFilter = ''; allSort = 'default'; render();
    }
    else if (b.dataset.act === 'watchlist' && b.dataset.k) {
      const [sid, fid] = b.dataset.k.split('|'), key = filmKey(sid, fid), entry = meta[key] || {};
      entry.watchlist = !entry.watchlist; meta[key] = entry; saveMeta(); render();
      toast(entry.watchlist ? 'Zur Watchlist hinzugefügt.' : 'Von der Watchlist entfernt.');
    }
    else if (b.dataset.act === 'mv-download') openMediathekDownload(+b.dataset.index);
    else if (b.dataset.act === 'mv-page') searchMediathek(mvQuery, +b.dataset.offset);
    else if (b.dataset.act === 'mv-close-dialog') $('#mediathek-dialog').close();
    else if (b.dataset.act === 'list' || b.dataset.act === 'all' || b.dataset.act === 'watchlist' || b.dataset.act === 'mediathek') { stack = []; cur = { v: b.dataset.act }; render(); }
    else if (b.dataset.act === 'closeplayer') closePlayer();
    else if (b.dataset.act === 'settings') panel();
  });
  document.addEventListener('change', (e) => {
    if (cur.v !== 'all') return;
    const control = e.target;
    if (control.id === 'all-status') allStatusFilter = control.value;
    else if (control.id === 'all-tag') allTagFilter = control.value;
    else if (control.id === 'all-sort') allSort = control.value;
    else return;
    render();
    document.getElementById(control.id)?.focus();
  });
  $('#panel').addEventListener('click', (e) => { if (e.target === $('#panel')) $('#panel').close(); });
  $('#q').addEventListener('input', (e) => {
    const v = e.target.value;
    if (!v.trim()) { if (cur.v === 'search') { cur = stack.pop() || { v: 'home' }; render(); $('#q').focus(); } return; }
    if (cur.v !== 'search') stack.push(cur);
    cur = { v: 'search', a: v }; render(); $('#q').value = v;
  });
  function moveFocus(k) {
    const dlg = $('#panel').open, root = dlg ? '#panel' : '#view,#top';
    const set = [...document.querySelectorAll(root.split(',').map((r) => `${r} .card,${r} .btn,${r} .crumb,${r} .seg button,${r} nav button,${r} .brand,${r} .icon`).join(',') + (dlg ? '' : ',#q'))].filter((e) => e.offsetParent && !e.disabled);
    const a = document.activeElement; if (!set.includes(a)) { set[0] && set[0].focus(); return; }
    const r = a.getBoundingClientRect(), x0 = r.x + r.width / 2, y0 = r.y + r.height / 2; let best, bd = 1e12;
    for (const e of set) {
      if (e === a) continue; const q = e.getBoundingClientRect(), x = q.x + q.width / 2 - x0, y = q.y + q.height / 2 - y0;
      const ok = k === 'ArrowRight' ? x > 8 && Math.abs(y) < Math.abs(x) * 1.6 + r.height / 2 : k === 'ArrowLeft' ? x < -8 && Math.abs(y) < Math.abs(x) * 1.6 + r.height / 2 : k === 'ArrowDown' ? y > 8 && Math.abs(x) < Math.abs(y) * 1.6 + r.width / 2 : y < -8 && Math.abs(x) < Math.abs(y) * 1.6 + r.width / 2;
      if (!ok) continue; const d = x * x + y * y; if (d < bd) { bd = d; best = e; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
  }
  document.addEventListener('keydown', (e) => {
    if (!pl.hidden) {
      if (e.key === 'Escape' || e.key === 'Backspace') closePlayer();
      else if (e.key === ' ') { toggle(); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { vid.currentTime += 10; showUi(); } else if (e.key === 'ArrowLeft') { vid.currentTime -= 10; showUi(); }
      else if (e.key.toLowerCase() === 'c') $('#pcc').click();
      else if (e.key.toLowerCase() === 'f' || e.key === 'F11') api.fullscreen();
      return;
    }
    if (e.key === 'F11') { api.fullscreen(); return; }
    if ($('#editor').open || $('#mediathek-dialog').open) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement !== $('#q')) { if (e.key === 'Escape') document.activeElement.blur(); return; }
    if (document.activeElement.isContentEditable) { if (e.key === 'Escape') document.activeElement.blur(); return; }
    const inInput = document.activeElement === $('#q');
    if (e.key === 'Escape') { if ($('#panel').open) return; if (inInput) { $('#q').value = ''; $('#q').blur(); } back(); return; }
    if (e.key === 'Backspace' && !inInput) { back(); return; }
    if (e.key === '/' && !inInput && !$('#panel').open) { $('#q').focus(); e.preventDefault(); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (inInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      e.preventDefault(); moveFocus(e.key);
    }
  });

  /* ---------- Start ---------- */
  window.__fm = { lib: () => LIB, reload: async () => { LIB = await api.lib(); migrateProgress(); await checkNew(); render(); }, meta: () => meta, saveMeta, groups: () => NEW, ignore: ignoreNew, renderMarkdown, noteToMarkdown, parseTags };
  const poll = async () => { if (await checkNew() && cur.v === 'home' && !document.querySelector('dialog[open]') && pl.hidden) render(); };
  setInterval(poll, 20000); addEventListener('focus', poll);
  window.__nav = (v, a, b) => { cur = { v: v === 'series' && !a ? 'list' : v, a, b }; render(); };
  window.__play = (s, f) => playFilm(s, f, 'start');
  (async () => {
    CFG = await api.cfg(); applyGlobalTheme(); LIB = await api.lib(); migrateProgress();
    HAS_WHISPER = await api.hasWhisper(); await checkNew(); render();
    if (storageReadProblem) toast('Einige lokale App-Daten waren ungültig und werden ohne sie geladen.', 'error');
  })();
})();
