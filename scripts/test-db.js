import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

export async function openTestDatabase() {
  const mongo = process.env.MONGO_URI ? null : await MongoMemoryServer.create({
    binary: { version: '7.0.24' },
  });
  const dbName = 'crs_test_' + randomUUID().replaceAll('-', '');
  try {
    await mongoose.connect(process.env.MONGO_URI || mongo.getUri(), { dbName });
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  } catch (error) {
    await mongoose.disconnect();
    await mongo?.stop();
    throw error;
  }
  return async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      await mongo?.stop();
    }
  };
}
