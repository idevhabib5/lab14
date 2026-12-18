import { mkdirSync, writeFileSync } from 'node:fs';

const courses = '/api/v1/courses';
const one = courses + '/{{courseCode}}';
const absent = courses + '/ZZZ999';
const good = { code: 'PMN101', title: 'Postman Course', department: 'CS', creditHours: 3, capacity: 30 };
const check = (name, assertion) => `pm.test(${JSON.stringify(name)}, () => ${assertion});`;
const event = (...exec) => ({ listen: 'test', script: { type: 'text/javascript', exec } });
function request(name, method, path, status, { body, role, token, code, checks = [], headers = {} } = {}) {
  if (role) headers.Authorization = 'Bearer {{' + role + 'Token}}';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const tests = [check('HTTP ' + status, `pm.response.to.have.status(${status})`)];
  if (code) tests.push(check(code, `pm.expect(pm.response.json()).to.eql(${JSON.stringify({ error: { status, code } })})`));
  return {
    name, event: [event(...tests, ...checks)],
    request: { method, url: '{{baseUrl}}' + path,
      header: Object.entries(headers).map(([key, value]) => ({ key, value })),
      ...(body && { body: { mode: 'raw', raw: JSON.stringify(body) } }) },
  };
}
const login = role => request('Login as ' + role, 'POST', '/api/auth/login', 200, {
  body: { email: '{{' + role + 'Email}}', password: '{{demoPassword}}' },
  checks: [check('issued access token', "pm.expect(pm.response.json().accessToken).to.be.a('string').and.not.empty"),
    `pm.environment.set('${role}Token', pm.response.json().accessToken);`],
});
const teacher = { role: 'teacher' };
const title = { title: 'Updated Postman Course' };
const validate = (name, body, fields) => request(name, 'POST', courses, 422, { ...teacher, body, checks: [
  check('validation code', "pm.expect(pm.response.json().error.code).to.eql('VALIDATION_FAILED')"),
  check('invalid fields', `pm.expect(pm.response.json().error.details.map(d => d.field)).to.have.members(${JSON.stringify(fields)})`),
] });
const collection = {
  info: { name: 'CRS Lab 14', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  event: [event(check('correlation id', "pm.response.to.have.header('x-correlation-id')"),
    check('under 500 ms', 'pm.expect(pm.response.responseTime).to.be.below(500)'))],
  item: [
    { name: '01_Success', item: [
      request('Health', 'GET', '/health', 200), ...['teacher', 'student', 'admin'].map(login),
      request('List courses', 'GET', courses, 200, { checks: [check('course array', "pm.expect(pm.response.json().data).to.be.an('array')")] }),
      request('Create course', 'POST', courses, 201, {
        ...teacher, body: { ...good, enrolled: 99 }, headers: { 'x-correlation-id': 'task4-FA23-BCS-116' },
        checks: [check('location', "pm.expect(pm.response.headers.get('Location')).to.eql('/api/v1/courses/PMN101')"),
          check('server-managed enrolled', 'pm.expect(pm.response.json().data.enrolled).to.eql(0)'),
          "pm.environment.set('courseCode', pm.response.json().data.code);"],
      }),
      request('Get course by code', 'GET', one, 200, { checks: [check('stored course', "pm.expect(pm.response.json().data.title).to.eql('Postman Course')")] }),
      request('Update title', 'PATCH', one, 200, { ...teacher, body: title, checks: [check('new title', "pm.expect(pm.response.json().data.title).to.eql('Updated Postman Course')")] }),
    ] },
    { name: '02_Validation', item: [
      validate('Missing fields', {}, Object.keys(good)),
      validate('Wrong type', { ...good, creditHours: 'three' }, ['creditHours']),
      validate('Short title', { ...good, title: 'x' }, ['title']),
      request('Unknown code', 'GET', absent, 404, { code: 'NOT_FOUND' }),
      request('Code is read-only', 'PATCH', one, 422, { ...teacher, body: { code: 'PMN102' }, code: 'READ_ONLY_FIELD' }),
      request('Update unknown course', 'PATCH', absent, 404, { ...teacher, body: title, code: 'NOT_FOUND' }),
    ] },
    { name: '03_Auth', item: [
      request('Missing token', 'POST', courses, 401, { body: good, code: 'TOKEN_REQUIRED' }),
      request('Malformed token', 'DELETE', one, 401, { token: 'malformed', code: 'INVALID_TOKEN' }),
      request('Student cannot update', 'PATCH', one, 403, { role: 'student', body: title, code: 'FORBIDDEN' }),
      request('Student cannot delete', 'DELETE', one, 403, { role: 'student', code: 'FORBIDDEN' }),
    ] },
    { name: '04_Cleanup', item: [
      request('Admin deletes', 'DELETE', one, 204, { role: 'admin' }),
      request('Already deleted', 'DELETE', one, 404, { role: 'admin', code: 'NOT_FOUND' }),
    ] },
  ],
};
const values = { baseUrl: 'http://localhost:3000', demoPassword: 'password123', courseCode: '' };
for (const role of ['teacher', 'student', 'admin']) {
  values[role + 'Email'] = role + '@example.com';
  values[role + 'Token'] = '';
}
const environment = { name: 'Lab 14 local demo', values: Object.entries(values).map(([key, value]) => ({ key, value, enabled: true })) };
mkdirSync('postman', { recursive: true });
for (const [name, data] of [['crs.collection', collection], ['local.env', environment]]) {
  writeFileSync('postman/' + name + '.json', JSON.stringify(data, null, 2) + '\n');
}
