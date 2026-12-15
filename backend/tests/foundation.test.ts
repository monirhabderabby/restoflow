import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/lib/errors.js';
import { prisma } from '../src/lib/prisma.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import express from 'express';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('foundation', () => {
  it('GET /api/v1/health returns 200 when Mongo is reachable', async () => {
    const res = await request(createApp()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });

  it('GET /api/v1/health returns 503 when Mongo is unreachable', async () => {
    const spy = vi.spyOn(prisma, '$runCommandRaw').mockRejectedValueOnce(new Error('down'));
    const res = await request(createApp()).get('/api/v1/health');
    spy.mockRestore();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('INTERNAL');
  });

  it('unknown route returns the error envelope with 404', async () => {
    const res = await request(createApp()).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('serialises AppError into the envelope', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new AppError(409, 'BOOKING_CONFLICT', 'taken', [
        { path: 'startAt', message: 'overlap' },
      ]);
    });
    app.use(errorHandler);
    const res = await request(app).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'BOOKING_CONFLICT',
      message: 'taken',
      details: [{ path: 'startAt', message: 'overlap' }],
    });
  });

  it('hides internals on unexpected errors', async () => {
    const app = express();
    app.get('/crash', () => {
      throw new Error('secret db detail');
    });
    app.use(errorHandler);
    const res = await request(app).get('/crash');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret db detail');
  });

  it('replica set supports Prisma $transaction (commit and rollback)', async () => {
    const mk = (name: string) => ({
      name,
      subdomain: name,
      logoUrl: 'https://x/y.png',
      hqAddress: 'a',
    });
    await prisma.tenant.deleteMany();
    await prisma.$transaction(async (tx) => {
      await tx.tenant.create({ data: mk('committed') });
    });
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.tenant.create({ data: mk('rolled-back') });
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');
    const names = (await prisma.tenant.findMany()).map((t) => t.name);
    expect(names).toContain('committed');
    expect(names).not.toContain('rolled-back');
    await prisma.tenant.deleteMany();
  });
});
