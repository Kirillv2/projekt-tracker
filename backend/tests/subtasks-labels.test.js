require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const t = Date.now();
const key = 'SL' + String(t).slice(-5);
let ownerToken, fremdToken, projectId, taskId, subtaskId, labelId;

async function neuerNutzer(email) {
    await request(app).post('/api/auth/register')
        .send({ email, name: 'Tester', password: 'geheim123' });
    const login = await request(app).post('/api/auth/login')
        .send({ email, password: 'geheim123' });
    return login.body.token;
}

beforeAll(async () => {
    ownerToken = await neuerNutzer(`slowner${t}@test.de`);
    fremdToken = await neuerNutzer(`slfremd${t}@test.de`);

    const p = await request(app).post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'SubtaskLabelTest', key });
    projectId = p.body.id;

    const task = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Hauptaufgabe' });
    taskId = task.body.id;
});

afterAll(() => pool.end());

test('E02-US02-FR01: Unteraufgabe ohne Titel wird abgelehnt', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/subtasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({});
    expect(res.status).toBe(400);
});

test('E02-US02-FR01: Unteraufgabe anlegen, abhaken und löschen', async () => {
    const create = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/subtasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Schritt 1 erledigen' });
    expect(create.status).toBe(201);
    expect(create.body.done).toBe(false);
    subtaskId = create.body.id;

    const toggle = await request(app).patch(`/api/projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ done: true });
    expect(toggle.status).toBe(200);
    expect(toggle.body.done).toBe(true);

    const list = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/subtasks`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const del = await request(app).delete(`/api/projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(del.status).toBe(200);
});

test('E02-US02-FR02: Label anlegen, doppelt ablehnen und an Aufgabe hängen', async () => {
    const create = await request(app).post(`/api/projects/${projectId}/labels`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Bug', color: '#ff0000' });
    expect(create.status).toBe(201);
    labelId = create.body.id;

    const dup = await request(app).post(`/api/projects/${projectId}/labels`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Bug' });
    expect(dup.status).toBe(409);

    const attach = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/labels`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ label_id: labelId });
    expect(attach.status).toBe(201);

    const taskLabels = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/labels`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(taskLabels.status).toBe(200);
    expect(taskLabels.body.map((l) => l.name)).toContain('Bug');
});

test('E02-US02-FR02: Aufgaben nach Label filtern und Label entfernen', async () => {
    const filtered = await request(app).get(`/api/projects/${projectId}/labels/${labelId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.map((item) => item.id)).toContain(taskId);

    const detach = await request(app).delete(`/api/projects/${projectId}/tasks/${taskId}/labels/${labelId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(detach.status).toBe(200);

    const afterDetach = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/labels`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(afterDetach.body).toHaveLength(0);
});

test('E07-US02-FR01: Nicht-Mitglied darf keine Unteraufgaben oder Labels anlegen', async () => {
    const res1 = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/subtasks`)
        .set('Authorization', `Bearer ${fremdToken}`)
        .send({ title: 'Verboten' });
    expect(res1.status).toBe(403);

    const res2 = await request(app).post(`/api/projects/${projectId}/labels`)
        .set('Authorization', `Bearer ${fremdToken}`)
        .send({ name: 'Verboten' });
    expect(res2.status).toBe(403);
});