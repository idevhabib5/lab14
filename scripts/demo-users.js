import bcrypt from 'bcryptjs';
import { User } from '../src/auth.js';

export const demoPassword = 'password123';
export async function seedDemoUsers() {
  const passwordHash = await bcrypt.hash(demoPassword, 10);
  for (const role of ['student', 'teacher', 'admin']) {
    const email = role + '@example.com';
    await User.updateOne({ email }, { $setOnInsert: { role, email, passwordHash } }, { upsert: true });
  }
}
