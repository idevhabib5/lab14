import mongoose from 'mongoose';
import { seedDemoUsers } from './demo-users.js';
await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/crs_lab14');
try {
  await seedDemoUsers();
} finally {
  await mongoose.disconnect();
}
