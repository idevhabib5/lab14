import express from 'express';
import { correlation, logger } from './logger.js';
import { ApiError, Course, createCourse, courseInput, requireCourse } from './courses.js';
import { authorize, login } from './auth.js';

export default async function createApp(secret = process.env.JWT_ACCESS_SECRET) {
  if (!secret) throw new Error('Set JWT_ACCESS_SECRET');
  const app = express();
  app.use(correlation);
  app.use(express.json());
  const courses = '/api/v1/courses';
  const byCode = courses + '/:code';
  const editor = authorize(secret, ['teacher', 'admin']);
  app.get('/health', (req, res) => res.json({ status: 'up' }));
  app.post('/api/auth/login', login(secret));
  app.get(courses, async (req, res) => res.json({ data: await Course.find().sort({ code: 1 }) }));
  app.post(courses, editor, async (req, res) => {
    const data = await createCourse(courseInput(req.body));
    res.location(courses + '/' + data.code).status(201).json({ data });
  });
  app.get(byCode, async (req, res) => {
    res.json({ data: requireCourse(await Course.findOne({ code: req.params.code })) });
  });
  app.patch(byCode, editor, async (req, res) => {
    const data = await Course.findOneAndUpdate({ code: req.params.code },
      { $set: courseInput(req.body, true) }, { returnDocument: 'after' });
    res.json({ data: requireCourse(data) });
  });
  app.delete(byCode, authorize(secret, ['admin']), async (req, res) => {
    requireCourse(await Course.findOneAndDelete({ code: req.params.code }));
    res.sendStatus(204);
  });
  app.use((req, res) => res.status(404).json({ error: { status: 404, code: 'NOT_FOUND' } }));
  app.use((err, req, res, next) => {
    let error = err instanceof ApiError ? err.body : undefined;
    if (err.type === 'entity.parse.failed') error = { status: 400, code: 'INVALID_JSON' };
    if (err.type === 'entity.too.large') error = { status: 413, code: 'BODY_TOO_LARGE' };
    if (err.code === 11000) error = { status: 409, code: 'DUPLICATE' };
    if (!error) {
      logger.error({ errorType: err.name }, 'unhandled error');
      error = { status: 500, code: 'INTERNAL_ERROR' };
    }
    res.status(error.status).json({ error });
  });
  return app;
}
