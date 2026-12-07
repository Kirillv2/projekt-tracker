require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const t = Date.now();
const key = 'CM' + String(t).slice(-5);
const memberEmail = `max${t}@test.de`;
let ownerToken, memberToken, memberId, fremdToken, projectId, taskId;

async function neuerNutzer(email, name) {
    const reg = await request(app).post('/api/auth/register')
        .send({ email, name, password: 'geheim123' });
    const login = await request(app).post('/api/auth/login')
        .send({ email, password: 'geheim123' });
    return { token: login.body.token, id: reg.body.id };
}

beforeAll(async () => {
    ownerToken = (await neuerNutzer(`cowner${t}@test.de`, 'Lena Leitung')).token;
    const member = await neuerNutzer(memberEmail, 'Max Mitglied');
    memberToken = member.token;
    memberId = member.id;
    fremdToken = (await neuerNutzer(`cfremd${t}@test.de`, 'Gina Gast')).token;

    const p = await request(app).post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Kommentartest', key });
    projectId = p.body.id;

    await request(app).post(`/api/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ email: memberEmail });

    const task = await request(app).post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Aufgabe mit Kommentaren' });
    taskId = task.body.id;
});

afterAll(() => pool.end());

test('E05-US01-FR01: Leerer Kommentar wird abgelehnt', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ body: '   ' });
    expect(res.status).toBe(400);
});

test('E05-US01-FR01: Kommentare werden chronologisch mit Autor gespeichert', async () => {
    const c1 = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ body: 'Erster Kommentar' });
    expect(c1.status).toBe(201);
    expect(c1.body.author_name).toBe('Lena Leitung');

    const c2 = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ body: 'Zweiter Kommentar' });
    expect(c2.status).toBe(201);

    const list = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.map((c) => c.body)).toEqual(['Erster Kommentar', 'Zweiter Kommentar']);
});

test('E05-US01-FR02: @Erwähnung erzeugt Benachrichtigung für Projektmitglied', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ body: 'Hallo @Max, bitte einmal prüfen!' });
    expect(res.status).toBe(201);
    expect(res.body.mentioned_user_ids).toContain(memberId);

    const notif = await pool.query(
        `SELECT * FROM notifications WHERE user_id = $1 AND task_id = $2 AND type = 'mention'`,
        [memberId, taskId]
    );
    expect(notif.rows.length).toBeGreaterThanOrEqual(1);
});

test('E07-US02-FR01: Nicht-Mitglied darf keine Kommentare lesen oder schreiben', async () => {
    const r1 = await request(app).get(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${fremdToken}`);
    expect(r1.status).toBe(403);

    const r2 = await request(app).post(`/api/projects/${projectId}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${fremdToken}`)
        .send({ body: 'Unbefugt' });
    expect(r2.status).toBe(403);
});