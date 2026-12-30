import { sql } from 'drizzle-orm';

import type { Database } from './db/client.js';
import { componentPhotos, projectFiles } from './db/schema.js';
import { HttpError } from './errors.js';

/** Serializa quem está gravando arquivo, para dois envios juntos não passarem do espaço */
const FILES_LOCK_KEY = 727_002;

export const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

/** Tipo da imagem pelos primeiros bytes: o nome e o Content-Type são o que a pessoa quiser escrever */
export function imageType(head: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Arquivos dos projetos e fotos das peças dividem o mesmo espaço */
export async function usedBytes(db: Pick<Database, 'execute'>): Promise<number> {
  const { rows } = await db.execute<{ used: number }>(sql`
    select ((select coalesce(sum(size), 0) from ${projectFiles})
          + (select coalesce(sum(size), 0) from ${componentPhotos}))::float8 as used`);
  return rows[0]!.used;
}

/** Chame dentro da transação que grava, depois de apagar o que o arquivo novo substitui */
export async function ensureSpace(tx: Pick<Database, 'execute'>, size: number, quotaBytes: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(${FILES_LOCK_KEY})`);
  const used = await usedBytes(tx);
  if (used + size > quotaBytes) {
    throw new HttpError(
      413,
      `Acabou o espaço para arquivos (${megabytes(used)} de ${megabytes(quotaBytes)}). Apague arquivos antigos de algum projeto.`,
    );
  }
}
