# Frontend – Stand & Backend-Lücken

## Architektur (`src/`)
- `api/` – HTTP-Client (`client.js`) und alle genutzten Endpunkte (`endpoints.js`)
- `hooks/` – `useProjectBoard` (Projekt, Aufgaben, Spalten, Mutationen), `useMyTasks`, `useProjectActivity`
- `lib/` – Konstanten, Datums-/Filterlogik, **Spaltenlogik (`columns.js`)**
- `components/` – Sidebar, Header, KanbanBoard/-Column, TaskCard, TaskModal, TaskDetail (Drawer), FilterBar, SearchBar, MyTasks, ProjectOverview …
- `pages/` – `Workspace` (Shell), `Dashboard` (Übersicht), `BoardPage`, `ActivityPage`

## Lokale Übergangslösungen (müssen durch Backend-Endpunkte ersetzt werden)
| Funktion | Fehlt im Backend | Aktuelle Lösung |
|---|---|---|
| Spalten laden | `GET /projects/:id/columns` (id, name, position, wip_limit) | Rekonstruktion aus `/dashboard/:id` (`byStatus`) + `column_id` der Aufgaben; leere Spalten-ids werden gecacht/geschätzt |
| Spalte anlegen / umbenennen / löschen / sortieren | `POST/PATCH/DELETE …/columns` | `localStorage` je Projekt (`pt-board-layout:<id>`) |
| WIP-Limit | Feld `wip_limit` existiert in der DB, aber keine API | `localStorage` |
| Aufgaben in rein lokalen Spalten | – | lokale Zuordnung (`localTasks`) |
| Meine Aufgaben (projektübergreifend) | `GET /tasks?assignee=me` | alle Projekte laden und clientseitig filtern |
| Projekt-Aktivitätsfeed | `GET /projects/:id/activities` | Verläufe der 12 zuletzt geänderten Aufgaben zusammenführen |
| Labels je Aufgabe im Board | Labels im Task-Objekt | ein Aufruf je Label (`/labels/:id/tasks`) |
| Aufgabe direkt in gewünschter Spalte anlegen | `column_id` bei `POST …/tasks` | erst anlegen (landet in 1. Spalte), dann verschieben |

Die UI nutzt nur das Ergebnis von `buildColumns`/`groupTasks`; beim Wechsel auf echte Endpunkte genügt es, `inferServerColumns` und die Layout-Mutationen in `useProjectBoard` zu ersetzen.
