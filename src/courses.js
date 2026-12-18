import mongoose from 'mongoose';
import { logger } from './logger.js';

const schema = new mongoose.Schema({
  code: { type: String, unique: true, required: true },
  title: String, department: String, creditHours: Number, capacity: Number,
  enrolled: { type: Number, default: 0 },
}, { versionKey: false });
export const Course = mongoose.model('Course', schema);

export class ApiError extends Error {
  constructor(status, code, details) {
    super(code);
    this.body = { status, code, ...(details && { details }) };
  }
}

const integerBetween = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
const fields = {
  code: v => typeof v === 'string' && /^[A-Z]{2,6}[0-9]{3}$/.test(v),
  title: v => typeof v === 'string' && v.trim().length >= 3,
  department: v => typeof v === 'string' && v.trim().length > 0,
  creditHours: v => integerBetween(v, 6),
  capacity: v => integerBetween(v, Number.MAX_SAFE_INTEGER),
};
export function courseInput(body, patch = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
  if (patch && Object.hasOwn(body, 'code')) throw new ApiError(422, 'READ_ONLY_FIELD');
  const input = {};
  const details = [];
  for (const [field, valid] of Object.entries(fields)) {
    if (patch && !Object.hasOwn(body, field)) continue;
    if (valid(body[field])) input[field] = body[field];
    else details.push({ field });
  }
  if (patch && !Object.keys(input).length && !details.length) details.push({ field: 'body' });
  if (details.length) throw new ApiError(422, 'VALIDATION_FAILED', details);
  return input;
}

export async function createCourse(input) {
  const course = await Course.create(input);
  logger.info({ event: 'db.course.saved', code: course.code }, 'db: course persisted');
  return course;
}

export function requireCourse(course) {
  if (!course) throw new ApiError(404, 'NOT_FOUND');
  return course;
}
