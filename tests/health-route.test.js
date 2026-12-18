import { jest } from '@jest/globals';
import { GET } from '../crs-web/src/app/api/health/route.js';

test('web health reports down when the API is unreachable', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('refused'));
  try {
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'down' });
  } finally {
    fetch.mockRestore();
  }
});
