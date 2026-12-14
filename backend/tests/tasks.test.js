
require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const t = Date.now();
const key = 'TK' + String(t).slice(-5);
let ownerToken, fremdToken, projectId, taskId;

async function neuerNutzer(email) {
    await request(app).post('/api/auth/register')
        .send({ email, name: 'Tester', password: 'geheim123' });
    const login = await request(app).post('/api/auth/login')
        .send({ email, password: 'geheim123' });
    return login.body.token;
}

beforeAll(async () => {
    ownerToken = await neuerNutzer(`taskowner${t}@test.de`);
    fremdToken = await neuerNutzer(`taskfremd${t}@test.de`);
    const p = await request(app).post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Aufgabentest', key });
    projectId = p.body.id;
});

afterAll(() => pool.end());

test('E02-US01-FR01: Aufgabe ohne Titel wird abgelehnt', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ description: 'Kein Titel' });
    expect(res.status).toBe(400);
});

test('E07-US02-FR01: Nicht-Mitglied darf keine Aufgabe anlegen', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${fremdToken}`)
        .send({ title: 'Unbefugt' });
    expect(res.status).toBe(403);
});

test('E02-US01-FR01 + E02-US01-FR03: Aufgabe startet in 1. Spalte mit eindeutiger Kennung', async () => {
    const res1 = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Erste Aufgabe', priority: 'hoch' });
    expect(res1.status).toBe(201);
    expect(res1.body.key).toBe(`${key}-1`);
    taskId = res1.body.id;

    const res2 = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Zweite Aufgabe' });
    expect(res2.status).toBe(201);
    expect(res2.body.key).toBe(`${key}-2`);
});

test('E04-US02-FR01 + E04-US02-FR02: Priorität und Fälligkeitsdatum setzen und ändern', async () => {
    const dueDate = '2027-01-15';

    const created = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
            title: 'Aufgabe mit Fälligkeit',
            priority: 'hoch',
            due_date: dueDate
        });

    expect(created.status).toBe(201);
    expect(created.body.priority).toBe('hoch');
    expect(String(created.body.due_date).slice(0, 10)).toBe(dueDate);

    const updated = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${created.body.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
            priority: 'kritisch',
            due_date: '2027-01-20'
        });

    expect(updated.status).toBe(200);
    expect(updated.body.priority).toBe('kritisch');
    expect(String(updated.body.due_date).slice(0, 10)).toBe('2027-01-20');
});

test('E02-US01-FR04 + E05-US02-FR01 + E05-US02-FR02: Feldänderung erzeugt Aktivitätslog', async () => {
    const patch = await request(app).patch(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Geänderter Titel', priority: 'kritisch' });
    expect(patch.status).toBe(200);
    expect(patch.body.title).toBe('Geänderter Titel');

    const log = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/activities`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(log.status).toBe(200);
    const fields = log.body.map((a) => a.field);
    expect(fields).toContain('title');
    expect(fields).toContain('priority');
});

test('E02-US01-FR02: Zuweisung, Status und Fälligkeit setzen und abrufen', async () => {
    const me = await request(app).get('/api/auth/me')
        .set('Authorization', `Bearer ${ownerToken}`);
    const cols = await pool.query(
        'SELECT id FROM board_columns WHERE project_id = $1 ORDER BY position ASC',
        [projectId]
    );
    const zielSpalteId = cols.rows[1].id;

    const patch = await request(app).patch(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
            assignee_id: me.body.id,
            column_id: zielSpalteId,
            due_date: '2026-12-31'
        });
    expect(patch.status).toBe(200);

    const check = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(check.status).toBe(200);
    expect(check.body.assignee_id).toBe(me.body.id);
    expect(check.body.column_id).toBe(zielSpalteId);
    expect(check.body.due_date).toBeTruthy();
});

test('E02-US02-FR03: Aufgabe löschen entfernt sie vollständig', async () => {
    const del = await request(app).delete(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(del.status).toBe(200);

    const check = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(check.status).toBe(404);
});

test('E06-US01-FR01: Neue Zuweisung erzeugt Benachrichtigung', async () => {
    const mitgliedEmail = `zuweisung${t}@test.de`;

    // Zweiten Nutzer registrieren
    const registrierung = await request(app)
        .post('/api/auth/register')
        .send({
            email: mitgliedEmail,
            name: 'Zugewiesenes Mitglied',
            password: 'geheim123'
        });

    expect(registrierung.status).toBe(201);

    // Nutzer zum Projekt hinzufügen
    const hinzufuegen = await request(app)
        .post(`/api/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ email: mitgliedEmail });

    expect(hinzufuegen.status).toBe(201);

    // Aufgabe erstellen
    const aufgabe = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Aufgabe für Benachrichtigung' });

    expect(aufgabe.status).toBe(201);

    // Aufgabe dem neuen Mitglied zuweisen
    const zuweisung = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${aufgabe.body.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assignee_id: registrierung.body.id });

    expect(zuweisung.status).toBe(200);

    // Mitglied anmelden
    const login = await request(app)
        .post('/api/auth/login')
        .send({ email: mitgliedEmail, password: 'geheim123' });

    // Benachrichtigungen abrufen
    const benachrichtigungen = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${login.body.token}`);

    expect(benachrichtigungen.status).toBe(200);
    expect(benachrichtigungen.body).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                task_id: aufgabe.body.id,
                type: 'assignment'
            })
        ])
    );
});

