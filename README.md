# Filmothek

Persönliche Filmothek für Linux mit einem experimentellen Windows-Build. Deine eigenen Videodateien, geordnet nach Reihen, mit Fortschritt, Bewertungen und Notizen. Die lokale Bibliothek läuft ohne Konto; die Mediathek- und TMDB-Suche benötigen eine Internetverbindung.

Gebaut mit Electron, ohne Frontend-Framework und ohne Laufzeit-Abhängigkeiten.

## Funktionen

- Reihen und Filme in horizontalen Reihen, Banner mit dem zuletzt angesehenen Film
- Eigene breite Bannerbilder für Reihen und einzelne Filme, mit weichem Verlauf zum Hintergrund
- Akzentfarbe auf Wunsch automatisch aus dem aktuellen Reihen- oder Filmbanner ableiten
- Globale Themes: Hell, Dunkel oder Systemmodus mit mehreren Akzentfarben
- Suche über Titel, Jahr, Besetzung, Reihen und eigene Schlagwörter (Taste `/`)
- Eingebauter Player für MP4, M4V, WebM und OGV, andere Formate öffnen in mpv, VLC, Celluloid, Totem oder per `xdg-open`
- Fortschritt merken, „Weiter ansehen“, Vorschaubild beim Fahren über die Zeitleiste
- Untertitel: `.srt` und `.vtt` neben dem Film werden automatisch geladen (Taste `C`)
- MediathekViewWeb-Beiträge suchen, herunterladen und mit Fortschrittsanzeige direkt als Film in eine Reihe übernehmen
- Eigene Schlagwörter, Watchlist, Bewertung (Sterne) und formatierte Markdown-Notizen pro Film
- Alle Filme nach Verfügbarkeit, Watchlist oder Schlagwort filtern und global nach Titel, Jahr oder Reihe sortieren
- Am Ende eines Films den nächsten verfügbaren Film der Reihe vorschlagen und auf Wunsch starten
- Reihen direkt in der App anlegen, bearbeiten und löschen, mehrere Videodateien auf einmal hinzufügen
- Reihen teilen: Export und Import als JSON, ohne Filmdateien und ohne lokale Pfade
- Ordner überwachen: neue Dateien im Medienordner werden vorgeschlagen
- Filmdaten von TMDB nachladen (optional)
- Untertitel aus der Tonspur erzeugen mit Whisper (optional)
- Bedienung per Tastatur: Pfeile, `Enter`, `Esc`, `Backspace`, `F11`/`F` für Vollbild

Unter **Einstellungen** lässt sich die Darstellung global auf Hell, Dunkel oder den Systemmodus setzen. Dazu gibt es fünf Akzentfarben. Aktivierte Bannerfarben einer Reihe haben auf deren Reihen- und Filmseiten Vorrang.

## Neu in Version 0.6.0

- TMDB-Suche mit eigenem Suchbegriff, Unterstützung für TV-Folgen und Bestätigung vor dem Ersetzen vorhandener Bilder.
- „Alle Filme“ mit kombinierten Filtern nach Verfügbarkeit, Watchlist und Schlagwort sowie globaler Sortierung.
- Verständlichere Rückmeldungen und sichereres Bearbeiten von Reihen; neues Filmothek-App-Icon.

## Neu in Version 0.5.0

- Globale Themes mit fünf Akzentfarben; optional übernimmt eine Reihe oder ein Film die Akzentfarbe des Banners.
- Reihen- und Filmbanner mit Verlauf zum unteren Rand sowie eine übersichtlichere Film-Detailansicht.
- MediathekViewWeb-Downloads zeigen Fortschritt, geladene Datenmenge und – sofern verfügbar – den Prozentwert. Abbruch sowie Erfolg und Fehler werden klar angezeigt.

## Screenshots

<p align="center">
  <img src="screenshots/filmothek-home.png" alt="Startseite mit Filmreihen" width="49%">
  <img src="screenshots/filmothek-series.png" alt="Ansicht einer Filmreihe" width="49%">
</p>
<p align="center">
  <img src="screenshots/filmothek-film.png" alt="Filmdetails mit Watchlist und Markdown-Notizen" width="49%">
  <img src="screenshots/filmothek-all.png" alt="Übersicht aller Filme" width="49%">
</p>
<p align="center">
  <img src="screenshots/filmothek-mediathek.png" alt="MediathekViewWeb-Suche" width="49%">
  <img src="screenshots/filmothek-player.png" alt="Eingebauter Videoplayer" width="49%">
</p>

Die Ansichten verwenden die mitgelieferten Beispieldaten; der Player zeigt ein synthetisches Testvideo. Filmdateien sind nicht im Repository enthalten.

## Entwicklung

Voraussetzung: Node.js 22.12 oder neuer.

```bash
npm install
npm start
```

Auf Systemen, auf denen die Electron-Sandbox nicht läuft (z. B. in Containern), hilft:

```bash
npm run start:nosandbox
```

## AppImage bauen

```bash
npm run dist
```

Das Ergebnis liegt in `dist/Filmothek-<Version>.AppImage`. Gebaut und getestet mit Electron 45.4.1.

## Windows-Installer bauen

Auf Windows mit Node.js 22.12 oder neuer im Projektordner ausführen:

```powershell
npm install
npm run dist:win
```

Der NSIS-Installer für 64-Bit-Windows wird unter `dist/Filmothek-<Version>.exe` erstellt. Ein Windows-Build lässt sich auch von Linux aus anstoßen, dafür wird jedoch Wine benötigt; alternativ kann der Befehl auf einem Windows-Rechner oder Windows-CI-Runner ausgeführt werden.

Der Windows-Build ist experimentell und nicht vollständig plattformangepasst. Insbesondere die Erkennung und Verwendung externer Player sowie die Whisper-Untertitelerzeugung verwenden derzeit Linux-spezifische Funktionen und sind unter Windows möglicherweise nicht verfügbar.

## GitHub-Release veröffentlichen

Wenn ein Versions-Tag im Format `v*` gepusht wird, baut GitHub Actions die Linux-AppImage- und Windows-NSIS-Version und hängt beide Dateien automatisch an ein GitHub-Release an:

```bash
git tag -a vX.Y.Z -m "Release vX.Y.Z"
git push origin vX.Y.Z
```

Der Workflow muss bereits im Commit des Tags enthalten sein. Der Build- und Veröffentlichungsstatus ist im Tab „Actions“ des GitHub-Repositories sichtbar.

## Projektstruktur

```
main.js            Hauptprozess: Fenster, Dateisuche, Reihen laden/speichern, Mediathek-Downloads, TMDB, Untertitel
preload.js         Schmale, sichere Brücke (window.api) zwischen Hauptprozess und Oberfläche
renderer/
  index.html       Gerüst und Content-Security-Policy
  style.css        Gesamtes Styling
  app.js           Ansichten, Navigation, Player, Einstellungen, Fortschritt, Notizen
  extra.js         Reihen-Editor, Teilen, Ordnerhinweise, Sterne, Untertitel-Erzeugung
reihen/            Mitgelieferte Beispielreihe und Vorlage
build/icon.png     App-Icon für Linux
build/icon.svg     Vektorquelle des App-Icons
build/icon.ico     App-Icon für Windows
```

## Daten und Speicherorte

| Was | Wo |
| --- | --- |
| Filme | Medienordner, Standard `~/Videos/Filmothek`, in den Einstellungen änderbar |
| Eigene Reihen | `<userData>/reihen/*.json` (Ordner öffnen über Einstellungen) |
| Einstellungen | `<userData>/config.json` |
| Geladene Plakate | `<userData>/posters/` |
| Fortschritt, Bewertungen, Schlagwörter, Watchlist, Notizen | `localStorage` der App |

`<userData>` ist unter Linux in der Regel `~/.config/filmothek`.

Hinweis: Fortschritt, Bewertungen, Schlagwörter, Watchlist und Notizen liegen nur im `localStorage` und sind nicht Teil der Reihendateien. Ein Export dafür ist noch nicht eingebaut.
Mitgelieferte Beispielreihen können gelöscht werden; die App speichert ihre Ausblendung in `config.json`. Eigene Reihen werden beim Löschen aus dem Benutzer-Reihenordner entfernt.

## Reihen-Format

Eine Reihe ist eine JSON-Datei. Dateipfade sind relativ zum Medienordner. Eine Vorlage liegt in `reihen/_vorlage.json`.

```json
{
  "id": "meine-reihe",
  "reihenfolge": 2,
  "titel": "Name der Reihe",
  "untertitel": "Kurzer Untertitel",
  "beschreibung": "Ein bis zwei Sätze.",
  "farbe": "#6a5a8a",
  "cover": "meine-reihe/cover.jpg",
  "banner": "meine-reihe/banner.jpg",
  "bannerAccent": true,
  "gruppen": [
    {
      "titel": "Filme",
      "filme": [
        {
          "id": "film-1",
          "titel": "Titel",
          "jahr": "2000",
          "besetzung": "Name, Name",
          "beschreibung": "Worum geht es?",
          "datei": "meine-reihe/film-1.mkv",
          "poster": "meine-reihe/film-1.jpg",
          "banner": "meine-reihe/film-1-banner.jpg",
          "farbe": "#6a5a8a"
        }
      ]
    }
  ]
}
```

Dateien werden auch gefunden, wenn nur die Endung abweicht (`film.mkv` oder `film.mp4`). Fehlt ein Plakat, sucht die App ein Bild mit gleichem Namen neben dem Video (`.jpg`, `.jpeg`, `.png`, `.webp`).
Banner sind optionale, breite Bilder im Medienordner. Das Reihenbanner erscheint in der Reihenansicht; ein Filmbanner ersetzt dort den oberen Bildbereich und hat Vorrang vor dem Reihenbanner. Mit `bannerAccent: true` wird die Akzentfarbe aus dem aktuell angezeigten Banner ermittelt; ohne Banner dient die Reihenfarbe als Fallback.

## Optionale Erweiterungen

**MediathekViewWeb.** Die Suche fragt die öffentliche MediathekViewWeb-Schnittstelle ab; dafür ist eine Internetverbindung erforderlich. Direkte Videodateien können in den Filmothek-Medienordner geladen und einer Reihe hinzugefügt werden. HLS/M3U8-Streams werden nicht unterstützt.

**TMDB-Filmdaten.** Einen API-Schlüssel oder Read Access Token auf themoviedb.org erstellen und in den Einstellungen eintragen. Im Reihen-Editor kann für „Infos & Bilder laden“ ein eigener TMDB-Suchbegriff eingegeben werden; bleibt das Feld leer, wird der Filmtitel verwendet. TV-Folgen lassen sich über den Seriennamen oder direkt über ihren TMDB-Link suchen. Geladen werden Beschreibung, Jahr, Besetzung sowie verfügbare Plakate und Banner. Bei erfolgloser Suche probiert Filmothek es zusätzlich ohne Jahr und mit einem gekürzten Titel. Weicht der gefundene Titel oder das Jahr von der Suche ab, wird vor dem Übernehmen nachgefragt. Vorhandene Bilder werden nur nach Bestätigung durch neue TMDB-Bilder ersetzt; wenn TMDB kein neues Bild findet, bleibt das vorhandene erhalten. Bereits gepflegte Textangaben bleiben erhalten. Die Suche wird bewusst manuell ausgelöst, damit nicht automatisch ein falsches Bild zugeordnet wird. Diese App nutzt die TMDB-API, wird aber von TMDB nicht unterstützt oder zertifiziert.

**Untertitel aus der Tonspur.** Braucht [Whisper](https://github.com/openai/whisper) im `PATH` und ffmpeg:

```bash
pip install openai-whisper
```

Ist Whisper vorhanden, erscheint auf der Filmseite „Untertitel erzeugen“. Während der Erstellung zeigt ein Fortschrittsbalken den verarbeiteten Anteil der Filmlänge; die Generierung lässt sich abbrechen. Erfolg und Fehler werden anschließend angezeigt. Die `.vtt`-Datei landet neben dem Film.

**Externe Player.** Für Formate, die der eingebaute Player nicht abspielt (z. B. MKV), muss mpv, VLC, Celluloid oder Totem installiert sein.

## Automatische Screenshots

Mit `FILMOTHEK_SHOT=/pfad/prefix npm start` speichert die App nacheinander Screenshots von Start, Reihe, Film, Alle Filme, Mediathek und Player und beendet sich danach. Gedacht für schnelle visuelle Tests.

## KI-Hinweis und Rechte

Filmothek wurde größtenteils mit Unterstützung generativer KI im „Vibe-Coding“-Stil entwickelt. Die mitgelieferten Beispieldaten sind generisch; Filmdateien sind nicht im Repository enthalten.

Der Projektcode wird derzeit **ohne Open-Source-Lizenz** veröffentlicht. Damit wird keine allgemeine Erlaubnis zur Nutzung, Vervielfältigung, Veränderung oder Weiterverbreitung des Codes erteilt. Drittanbieter-Abhängigkeiten und externe Dienste unterliegen ihren jeweiligen Lizenzen und Nutzungsbedingungen. Eine vollständige rechtliche Prüfung aller Bestandteile wurde nicht durchgeführt.

Autor: `C0M-3`
