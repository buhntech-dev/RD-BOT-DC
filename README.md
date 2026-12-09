# RD-BOT-DC

Discord-Rettungsdienstbot mit Dienstpanel.

## Start

Node.js 20 oder neuer:

```bash
npm install
npm start
```

Der Hosting-Startpunkt kann entweder `index.js` (Kompatibilitätsdatei im Projekt-Root) oder `src/index.js` sein.

## Pflicht-Konfiguration

In Bot-Hosting unter **Startup / Variables / Environment** setzen:

- `DISCORD_TOKEN`: Bot-Token aus dem Discord Developer Portal

Alternativ akzeptiert der Bot auch `BOT_TOKEN` oder `TOKEN`.

## Optionale Variablen

- `CLIENT_ID`: Discord Application ID
- `GUILD_ID`: Discord Server ID (für sofortige Guild-Command-Registrierung)
- `RD_FORUM_ID`: Forum-Kanal-ID (Standard: `1580330284010709102`)
- `RD_WEB_API_URL`: Basis-URL der RD-Webseite
- `RD_API_TOKEN`: gemeinsamer API-Schlüssel zur Website
- `PORT`: HTTP-Health-Port (Standard: `3001`)

Niemals den echten Bot-Token committen oder öffentlich teilen.

## Discord

Nach erfolgreichem Login steht der Slash-Befehl `/dienst` zur Verfügung. Der Bot benötigt im Forumkanal mindestens die Berechtigungen zum Anzeigen des Kanals, Erstellen öffentlicher Threads und Senden von Nachrichten in Threads.

## Healthcheck

`GET /health` liefert den Bot-Status. `GET /api/duty` liefert die aktuell im Prozess gespeicherten Dienstmeldungen.
