import { can, type Permission, type Role } from '@almox/shared';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { userStocks } from '../db/schema.js';

interface Viewer {
  sub: string;
  role: Role;
  permissions: Permission[];
}

/**
 * Estoques que a pessoa pode ver, ou undefined quando são todos. Sem a permissão de ver tudo,
 * só os das categorias dela. Quem administra os estoques precisa enxergar todos.
 */
export async function visibleStocks(db: Database, viewer: Viewer): Promise<number[] | undefined> {
  if (can(viewer, 'viewAllStocks') || can(viewer, 'manageStocks')) return undefined;
  const rows = await db
    .select({ id: userStocks.stockId })
    .from(userStocks)
    .where(eq(userStocks.userId, Number(viewer.sub)));
  return rows.map((row) => row.id);
}
