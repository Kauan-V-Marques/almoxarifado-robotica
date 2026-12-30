import { DEFAULT_PERMISSIONS, type Permission } from '@almox/shared';

import type { Database } from './db/client.js';
import { settings } from './db/schema.js';

/** Permissões com que as contas novas começam (cadastro, Google ou criadas pelo capitão). */
export async function defaultPermissions(db: Pick<Database, 'select'>): Promise<Permission[]> {
  const [row] = await db.select().from(settings);
  return row?.defaultPermissions ?? DEFAULT_PERMISSIONS;
}

export async function saveDefaultPermissions(db: Database, permissions: Permission[]) {
  await db
    .insert(settings)
    .values({ defaultPermissions: permissions })
    .onConflictDoUpdate({ target: settings.id, set: { defaultPermissions: permissions } });
}
