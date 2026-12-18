import newman from 'newman';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { openTestDatabase } from './test-db.js';
import { seedDemoUsers } from './demo-users.js';
import createApp from '../src/app.js';

const closeDatabase = await openTestDatabase();
let server;
try {
  await seedDemoUsers();
  const app = await createApp(process.env.JWT_ACCESS_SECRET || randomBytes(32).toString('hex'));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const summary = await new Promise((resolve, reject) => newman.run({
    collection: 'postman/crs.collection.json',
    environment: 'postman/local.env.json',
    envVar: [{ key: 'baseUrl', value: 'http://127.0.0.1:' + server.address().port }],
    reporters: ['cli'],
  }, (error, result) => error ? reject(error) : resolve(result)));
  if (summary.run.failures.length) process.exitCode = 1;
} finally {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await closeDatabase();
}
