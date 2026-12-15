import bcrypt from 'bcryptjs';

const COST = 12;

export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, COST);

export const verifyPassword = (plain: string, hash: string): Promise<boolean> =>
  bcrypt.compare(plain, hash);

// Compared against when the email is unknown so response time doesn't reveal account existence.
export const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', COST);
