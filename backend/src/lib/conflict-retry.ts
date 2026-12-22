const isWriteConflict = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2034';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Mongo aborts concurrent transactions that write the same document (Prisma P2034) instead of
 * making them wait. Callers make every competing writer touch one shared document (a receipt
 * counter, a dining table) and retry the whole transaction here, with jittered backoff.
 * Anything other than a write conflict is rethrown at once.
 */
export async function withConflictRetry<T>(fn: () => Promise<T>, attempts = 60): Promise<T> {
  for (let i = 1; ; i += 1) {
    try {
      return await fn();
    } catch (e) {
      if (!isWriteConflict(e) || i >= attempts) throw e;
      await sleep(Math.random() * Math.min(200, 10 * i));
    }
  }
}
