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

test('E02-US01-FR01 + FR03: Aufgabe startet in 1. Spalte mit eindeutiger Kennung', async () => {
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

test('E02-US01-FR04 + E05-US02-FR01/02: Feldänderung erzeugt Aktivitätslog', async () => {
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

test('E02-US02-FR03: Aufgabe löschen entfernt sie vollständig', async () => {
    const del = await request(app).delete(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(del.status).toBe(200);

    const check = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(check.status).toBe(404);
});