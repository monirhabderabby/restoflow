import type { Express } from 'express';
import { createApp } from './src/app.js';

// Vercel entrypoint: it needs a default-exported app, while src/app.ts only exports a factory.
const app: Express = createApp();
// Behind Vercel's proxy: trust the first hop so req.ip (login rate limit) is the real client.
app.set('trust proxy', 1);

export default app;
