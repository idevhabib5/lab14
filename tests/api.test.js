import { jest } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import createApp from '../src/app.js';
import { Course } from '../src/courses.js';
import { openTestDatabase } from '../scripts/test-db.js';
import { lines, logger } from '../src/logger.js';

const path = '/api/v1/courses';
const good = { code: 'TST101', title: 'Testing Course', department: 'CS', creditHours: 3, capacity: 30 };
const secret = 'test-suite-only';
const token = (role, expiresIn = '5m') => jwt.sign({ role, sub: role }, secret, { expiresIn });
let teacher, student, admin;
const missing = { error: { status: 404, code: 'NOT_FOUND' } };
let api, closeDatabase;
const post = (body = good) => api.post(path).auth(teacher, { type: 'bearer' }).send(body);
const patch = (body, roleToken = teacher) => api.patch(path + '/TST101').auth(roleToken, { type: 'bearer' }).send(body);

beforeAll(async () => {
  closeDatabase = await openTestDatabase();
  api = request(await createApp(secret));
  teacher = token('teacher');
  student = token('student');
  admin = token('admin');
}, 900_000); // The first local run may need to download MongoDB.
beforeEach(async () => {
  await Course.deleteMany({});
  lines.length = 0;
});
afterEach(() => jest.restoreAllMocks());
afterAll(async () => { await closeDatabase?.(); });

describe('success', () => {
  test('lists courses', async () => {
    const res = await api.get(path).expect(200);
    expect(res.body.data).toEqual([]);
  });
  test('creates with Location and zero enrolment', async () => {
    const res = await post().expect(201).expect('Location', path + '/TST101');
    expect(res.body.data).toMatchObject({ ...good, enrolled: 0 });
  });
  test('reads a stored course by code', async () => {
    await post().expect(201);
    const res = await api.get(path + '/TST101').expect(200);
    expect(res.body.data).toMatchObject(good);
  });
  test('echoes safe ids and replaces invalid ids', async () => {
    await api.get('/health').set('x-correlation-id', 'trace-xyz').expect('x-correlation-id', 'trace-xyz');
    await api.get('/health').set('x-correlation-id', 'bad id!').expect('x-correlation-id', /^req-/);
  });
});

describe('validation', () => {
  test('unknown course returns the exact 404 contract', () => api.get(path + '/TST999').expect(404, missing));
  test.each([
    [{}, Object.keys(good)],
    [{ ...good, title: 'x' }, ['title']],
    [{ ...good, creditHours: 'three' }, ['creditHours']],
  ])('reports invalid fields for %j', async (body, fields) => {
    const res = await post(body).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details.map(d => d.field).sort()).toEqual([...fields].sort());
  });
  test('enrolled is server managed', async () => {
    const res = await post({ ...good, enrolled: 99 }).expect(201);
    expect(res.body.data.enrolled).toBe(0);
  });
});

describe('authentication', () => {
  const tampered = jwt.sign({ role: 'teacher' }, 'different-test-key');
  test.each([
    ['TOKEN_REQUIRED', ''], ['INVALID_TOKEN', tampered], ['TOKEN_EXPIRED', token('teacher', -10)],
  ])('rejects credentials with %s', async (code, value) => {
    const req = api.post(path);
    if (value) req.auth(value, { type: 'bearer' });
    await req.send(good).expect(401, { error: { status: 401, code } });
  });
});

describe('authorization', () => {
  test('student cannot delete', async () => {
    await post().expect(201);
    await api.delete(path + '/TST101').auth(student, { type: 'bearer' })
      .expect(403, { error: { status: 403, code: 'FORBIDDEN' } });
  });
  test('admin deletes once', async () => {
    await post().expect(201);
    const remove = () => api.delete(path + '/TST101').auth(admin, { type: 'bearer' });
    await remove().expect(204);
    await remove().expect(404, missing);
  });
});

describe('PATCH matrix', () => {
  test('teacher changes the stored title', async () => {
    await post().expect(201);
    const res = await patch({ title: 'Updated Course' }).expect(200);
    expect(res.body.data.title).toBe('Updated Course');
    expect((await api.get(path + '/TST101')).body.data.title).toBe('Updated Course');
  });
  test('code is read-only', async () => {
    await post().expect(201);
    await patch({ code: 'TST102' }).expect(422, { error: { status: 422, code: 'READ_ONLY_FIELD' } });
  });
  test('unknown course', () => patch({ title: 'Updated Course' }).expect(404, missing));
  test('student cannot edit', async () => {
    await post().expect(201);
    await patch({ capacity: 5 }, student).expect(403, { error: { status: 403, code: 'FORBIDDEN' } });
    expect((await api.get(path + '/TST101')).body.data.capacity).toBe(good.capacity);
  });
});

describe('structured logs', () => {
  test('records ordered events across an async database write', async () => {
    await post().set('x-correlation-id', 'trace-001').expect(201);
    const trace = lines.filter(l => l.correlationId === 'trace-001');
    expect(trace.map(l => l.msg)).toEqual(['request received', 'db: course persisted', 'request completed']);
    expect(trace[2]).toMatchObject({ status: 201, durationMs: expect.any(Number) });
    expect(trace[2]).not.toHaveProperty('event');
  });
  test('login failure warns with email and keeps credentials out of every log', async () => {
    const email = 'unknown@example.com';
    const password = 'password-marker-234';
    const authorization = 'Bearer header-marker-578';
    await api.post('/api/auth/login').set('Authorization', authorization)
      .send({ email, password }).expect(401);
    expect(lines).toContainEqual(expect.objectContaining({ email, level: 40, msg: 'login failed' }));
    logger.info({ req: { headers: { authorization }, body: { password } }, password }, 'redaction check');
    expect(JSON.stringify(lines)).not.toContain(password);
    expect(JSON.stringify(lines)).not.toContain('header-marker-578');
  });
  test('unexpected database failure logs error with request id', async () => {
    jest.spyOn(Course, 'findOne').mockRejectedValueOnce(new Error('database unavailable'));
    await api.get(path + '/TST101').set('x-correlation-id', 'trace-error')
      .expect(500, { error: { status: 500, code: 'INTERNAL_ERROR' } });
    expect(lines).toContainEqual(expect.objectContaining({ level: 50, correlationId: 'trace-error', msg: 'unhandled error' }));
  });
});
