// Runs `next dev|start` on 3000 if free, otherwise 3001 (restaurant-web often holds 3000 locally).
// An explicit PORT env var wins. Usage: node scripts/run-next.mjs dev|start [...next args]
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

const PREFERRED = [3000, 3001];

function isFree(port) {
  return new Promise((resolve) => {
    const srv = createServer()
      .once('error', () => resolve(false))
      .once('listening', () => srv.close(() => resolve(true)))
      // No host: same dual-stack bind as Next, so an IPv6 listener on the port is detected.
      .listen(port);
  });
}

async function pickPort() {
  if (process.env.PORT) return Number(process.env.PORT);
  for (const port of PREFERRED) if (await isFree(port)) return port;
  console.error(`super-admin: ports ${PREFERRED.join(' and ')} are both in use. Free one, or set PORT.`);
  process.exit(1);
}

const [command = 'dev', ...rest] = process.argv.slice(2);
const port = await pickPort();
if (port !== PREFERRED[0]) console.warn(`super-admin: port ${PREFERRED[0]} is busy, using ${port}.`);

const child = spawn('next', [command, '-p', String(port), ...rest], { stdio: 'inherit', shell: process.platform === 'win32' });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
