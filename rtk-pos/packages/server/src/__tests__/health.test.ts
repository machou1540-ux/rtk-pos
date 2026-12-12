import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fastify from 'fastify';

describe('GET /health', () => {
  let app: ReturnType<typeof fastify>;
  let address: { port: number };

  beforeAll(async () => {
    app = fastify({ logger: false });
    app.get('/health', async () => {
      return { status: 'ok' };
    });
    address = await app.listen({ port: 0 });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns status ok with HTTP 200', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });
});
