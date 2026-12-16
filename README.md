TaskFlow – Projekt- und Aufgaben-Tracker
Softwareprojekt HS Flensburg. Team: Kirill, Jegor, Tom, Mohammad. Webanwendung zur Verwaltung von Projekten und Aufgaben mit Kanban-Board.

Schnellstart
Voraussetzung: Node.js 22 oder neuer (https://nodejs.org, enthält npm). Sonst wird nichts gebraucht: keine Datenbank-Installation, kein pgAdmin, keine .env.

ZIP entpacken, im Ordner ein Terminal öffnen
npm ci
npm run dev
Im Browser http://localhost:5173 öffnen
Beim ersten Start legt das Backend die Datenbank automatisch an (Ordner backend/.pglite-data) und erstellt die Testkonten. Die Daten bleiben auch nach einem Neustart erhalten. Zum Zurücksetzen den Ordner backend/.pglite-data löschen.

Testkonten
Rolle	E-Mail	Passwort
Projektleitung	leitung@test.de	Test1234!
Mitglied	mitglied@test.de	Test1234!
Kein Mitglied	gast@test.de	Test1234!
Projektleitung und Mitglied sind im Demo-Projekt DEMO, der Gast nicht.







Technik
Frontend: React (Vite), @dnd-kit für Drag & Drop
Backend: Node.js + Express, JWT-Login, bcryptjs
Datenbank: PostgreSQL. Ohne eigene Datenbank-Konfiguration startet automatisch die eingebaute PostgreSQL-Variante PGlite (läuft direkt in Node.js).
Tests: Vitest + Supertest (Backend, mit In-Memory-DB PGlite), Playwright (E2E)
Ordnerstruktur
projekt-tracker/
├── backend/          Express-Server, Routen, Middleware, Tests
│   ├── db/schema.sql Datenbankschema
│   ├── db/seed.js    Testkonten und Demo-Projekt
│   └── tests/        Backend-Tests
├── frontend/         React-App
│   ├── src/          Seiten und Komponenten
│   └── e2e/          Playwright-Tests
├── scripts/          fr-abdeckung (prüft, ob jede Anforderung getestet ist)
└── package.json      Hauptskripte (npm-Workspaces)
Tests
npm test                 # Backend-Tests (keine Datenbank nötig)
npm run fr-abdeckung     # Abdeckung der Anforderungs-IDs
cd frontend && npx playwright install && npx playwright test   # E2E-Tests (App muss laufen)
Optional: mit eigenem PostgreSQL
Wer statt der eingebauten Datenbank ein echtes PostgreSQL (z. B. Version 18) nutzen will:

Datenbank tracker anlegen und Schema laden: psql -U postgres -d tracker -f backend/db/schema.sql
In backend/ die Datei .env anlegen mit DATABASE_URL=postgres://... und JWT_SECRET=...
npm run seed -w backend, danach npm run dev
Hinweise
GitHub Actions führt die Backend-Tests bei jedem Pull Request aus.
Anforderungen siehe Spezifikation (E01–E08, NFR01–NFR06).