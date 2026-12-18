import pino from 'pino';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

const context = new AsyncLocalStorage();
export const lines = [];
const stream = process.env.NODE_ENV === 'test'
  ? { write: line => lines.push(JSON.parse(line)) }
  : process.stdout;
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'crs-api' },
  redact: ['password', 'accessToken', 'authorization', 'req.headers.authorization', 'req.body.password'],
  // Pino merges per-line fields into the object returned by mixin.
  mixin: () => ({ ...context.getStore() }),
}, stream);

export function correlation(req, res, next) {
  const incoming = req.get('x-correlation-id');
  const correlationId = incoming && /^[A-Za-z0-9._-]{1,64}$/.test(incoming)
    ? incoming : 'req-' + randomUUID();
  res.set('x-correlation-id', correlationId);
  const start = process.hrtime.bigint();
  const store = { correlationId };
  context.run(store, () => {
    logger.info({ method: req.method, path: req.path }, 'request received');
    res.on('finish', () => context.run(store, () => {
      logger.info({
        method: req.method, path: req.route?.path || 'unmatched',
        status: res.statusCode, durationMs: Number(process.hrtime.bigint() - start) / 1e6,
      }, 'request completed');
    }));
    next();
  });
}
