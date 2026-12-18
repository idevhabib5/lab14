import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import createApp from './app.js';
import { logger } from './logger.js';

const demo = !process.env.MONGO_URI && !process.env.JWT_ACCESS_SECRET;
const secret = demo ? randomBytes(32).toString('hex') : process.env.JWT_ACCESS_SECRET;
const app = await createApp(secret);
let closeDatabase;
if (demo) {
  const { openTestDatabase } = await import('../scripts/test-db.js');
  const { seedDemoUsers } = await import('../scripts/demo-users.js');
  closeDatabase = await openTestDatabase();
  await seedDemoUsers();
} else {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/crs_lab14');
  closeDatabase = () => mongoose.disconnect();
}
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '127.0.0.1', () => {
  logger.info({ port, demo }, 'CRS API listening');
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(closeDatabase));
}
