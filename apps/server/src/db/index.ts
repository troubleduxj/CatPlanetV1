import { drizzle } from 'drizzle-orm/d1';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { Bindings } from '../env';
import * as schema from './schema';

/** Wraps the raw D1 binding in a typed Drizzle client. */
export function createDb(env: Bindings): DrizzleD1Database<typeof schema> {
  return drizzle(env.DB, { schema });
}

export type Db = ReturnType<typeof createDb>;
export { schema };
