import {
  can,
  CATEGORIES,
  type Category,
  type ComponentItem,
  componentSchema,
  idSchema,
  type Loan,
  loanSchema,
  matchesSearch,
  renewSchema,
  returnSchema,
} from '@almox/shared';
import { and, asc, desc, eq, getTableColumns, inArray, isNotNull, isNull, lt, type SQL, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { components, loans, projectItems, projects, stocks, users } from '../db/schema.js';
import { businessRule, forbidden, notFound } from '../errors.js';
import { visibleStocks } from './visible-stocks.js';

const idParam = z.object({ id: idSchema });

/**
 * Quantidade emprestada (e ainda não devolvida) de cada componente.
 * A coluna externa vai escrita por extenso: interpolada, o Drizzle a gera como "id"
 * sem o nome da tabela, e dentro da subconsulta ela seria lida como loans.id.
 */
const onLoan = sql<number>`coalesce((
  select sum(l.quantity) from loans l
   where l.component_id = "components"."id" and l.returned_at is null
), 0)::int`;

const photoId = sql<number | null>`(select p.id from component_photos p where p.component_id = "components"."id")`;

type ComponentRow = typeof components.$inferSelect & { onLoan: number; photoId: number | null; stockName: string };

function toComponent(row: ComponentRow): ComponentItem {
  const available = row.quantity - row.onLoan;
  return {
    id: row.id,
    stockId: row.stockId,
    stockName: row.stockName,
    name: row.name,
    sku: row.sku,
    category: row.category,
    quantity: row.quantity,
    minQuantity: row.minQuantity,
    location: row.location,
    weightG: row.weightG,
    price: row.price,
    dimensions: row.dimensions,
    photoId: row.photoId,
    onLoan: row.onLoan,
    available,
    lowStock: available <= row.minQuantity,
  };
}

interface ComponentFilter {
  id?: number;
  search?: string;
  category?: Category;
  stockId?: number;
  /** Estoques que a pessoa pode ver; undefined = todos */
  visible?: number[];
}

export async function listComponents(db: Pick<Database, 'select'>, filter: ComponentFilter = {}) {
  const conditions: SQL[] = [];
  if (filter.id) conditions.push(eq(components.id, filter.id));
  if (filter.visible) conditions.push(inArray(components.stockId, filter.visible));
  if (filter.stockId) conditions.push(eq(components.stockId, filter.stockId));
  if (filter.category) conditions.push(eq(components.category, filter.category));

  const rows = await db
    .select({ ...getTableColumns(components), onLoan, photoId, stockName: stocks.name })
    .from(components)
    .innerJoin(stocks, eq(stocks.id, components.stockId))
    .where(and(...conditions))
    .orderBy(asc(components.name), asc(stocks.name));
  const { search } = filter;
  // Aqui, e não com ILIKE: o PostgreSQL não ignora acentos sem uma extensão
  const found = search ? rows.filter((row) => matchesSearch(search, row.name, row.sku, row.location)) : rows;
  return found.map(toComponent);
}

/**
 * Trava o componente e só depois soma os empréstimos, em dois comandos: num só, quem esperou
 * pela trava ainda veria a soma de antes, e dois pedidos levariam a mesma última unidade.
 */
async function lockComponent(tx: Pick<Database, 'select'>, id: number, visible?: number[]) {
  const [component] = await tx.select().from(components).where(eq(components.id, id)).for('update');
  if (!component || (visible && !visible.includes(component.stockId))) throw notFound('Componente');
  const [loaned] = await tx.select({ onLoan, photoId }).from(components).where(eq(components.id, id));
  return { ...component, ...loaned! };
}

/** Estoque que não existe e estoque que a pessoa não pode ver dão a mesma resposta. */
async function findStockName(db: Database, id: number, visible?: number[]): Promise<string> {
  if (visible && !visible.includes(id)) throw notFound('Estoque');
  const [stock] = await db.select({ name: stocks.name }).from(stocks).where(eq(stocks.id, id));
  if (!stock) throw notFound('Estoque');
  return stock.name;
}

export async function listLoans(
  db: Database,
  filter: { id?: number; userId?: number; status?: 'open' | 'returned' | 'overdue' } = {},
): Promise<Loan[]> {
  const now = new Date();
  const conditions: SQL[] = [];
  if (filter.id) conditions.push(eq(loans.id, filter.id));
  if (filter.userId) conditions.push(eq(loans.userId, filter.userId));
  if (filter.status === 'open') conditions.push(isNull(loans.returnedAt));
  if (filter.status === 'returned') conditions.push(isNotNull(loans.returnedAt));
  if (filter.status === 'overdue') conditions.push(isNull(loans.returnedAt), lt(loans.dueAt, now));

  const rows = await db
    .select({
      loan: loans,
      component: { id: components.id, name: components.name, sku: components.sku, stockName: stocks.name },
      user: { id: users.id, name: users.name },
    })
    .from(loans)
    .innerJoin(components, eq(components.id, loans.componentId))
    .innerJoin(stocks, eq(stocks.id, components.stockId))
    .innerJoin(users, eq(users.id, loans.userId))
    .where(and(...conditions))
    .orderBy(desc(loans.borrowedAt), desc(loans.id));

  return rows.map(({ loan, component, user }) => ({
    id: loan.id,
    component,
    user,
    quantity: loan.quantity,
    purpose: loan.purpose,
    borrowedAt: loan.borrowedAt.toISOString(),
    dueAt: loan.dueAt.toISOString(),
    returnedAt: loan.returnedAt?.toISOString() ?? null,
    renewals: loan.renewals,
    overdue: loan.returnedAt === null && loan.dueAt < now,
  }));
}

export function inventoryRoutes(db: Database) {
  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);

    // ---------- Componentes ----------

    app.get('/components', async (request) => {
      const query = z
        .object({
          search: z.string().trim().optional(),
          stockId: idSchema.optional(),
          category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]).optional(),
        })
        .parse(request.query);
      return listComponents(db, { ...query, visible: await visibleStocks(db, request.user) });
    });

    app.post('/components', { onRequest: [app.requirePermission('createComponents')] }, async (request, reply) => {
      const data = componentSchema.parse(request.body);
      const stockName = await findStockName(db, data.stockId, await visibleStocks(db, request.user));
      const [created] = await db.insert(components).values(data).returning();
      return reply.status(201).send(toComponent({ ...created!, onLoan: 0, photoId: null, stockName }));
    });

    app.put('/components/:id', { onRequest: [app.requirePermission('editComponents')] }, async (request) => {
      const { id } = idParam.parse(request.params);
      const data = componentSchema.parse(request.body);
      const visible = await visibleStocks(db, request.user);
      const stockName = await findStockName(db, data.stockId, visible);

      return db.transaction(async (tx) => {
        const current = await lockComponent(tx, id, visible);
        if (data.quantity < current.onLoan) {
          throw businessRule(`Há ${current.onLoan} unidade(s) emprestada(s); a quantidade não pode ficar abaixo disso.`);
        }
        const [updated] = await tx.update(components).set(data).where(eq(components.id, id)).returning();
        return toComponent({ ...updated!, onLoan: current.onLoan, photoId: current.photoId, stockName });
      });
    });

    app.delete('/components/:id', { onRequest: [app.requireCaptain] }, async (request, reply) => {
      const { id } = idParam.parse(request.params);
      const [history] = await db.select({ id: loans.id }).from(loans).where(eq(loans.componentId, id)).limit(1);
      if (history) throw businessRule('Componente com histórico de empréstimos não pode ser excluído.');

      const used = await db
        .select({ name: projects.name })
        .from(projectItems)
        .innerJoin(projects, eq(projects.id, projectItems.projectId))
        .where(eq(projectItems.componentId, id));
      if (used.length > 0) throw businessRule(`Componente usado em projeto: ${used.map((p) => p.name).join(', ')}.`);

      const deleted = await db.delete(components).where(eq(components.id, id)).returning({ id: components.id });
      if (deleted.length === 0) throw notFound('Componente');
      return reply.status(204).send();
    });

    // ---------- Empréstimos ----------

    app.get('/loans', async (request) => {
      const query = z
        .object({
          status: z.enum(['open', 'returned', 'overdue']).optional(),
          mine: z.stringbool().optional(),
        })
        .parse(request.query);
      // Sem a permissão, só os próprios empréstimos; com ela, todos (ou só os seus com ?mine=true)
      const onlyMine = !can(request.user, 'viewAllLoans') || query.mine === true;
      return listLoans(db, { status: query.status, userId: onlyMine ? Number(request.user.sub) : undefined });
    });

    app.get('/loans/:id', async (request) => {
      const { id } = idParam.parse(request.params);
      const [loan] = await listLoans(db, { id });
      if (!loan) throw notFound('Empréstimo');
      if (!can(request.user, 'viewAllLoans') && loan.user.id !== Number(request.user.sub)) throw forbidden();
      return loan;
    });

    app.post('/loans', { onRequest: [app.requirePermission('borrow')] }, async (request, reply) => {
      const data = loanSchema.parse(request.body);
      const visible = await visibleStocks(db, request.user);
      const userId = Number(request.user.sub);

      const loanId = await db.transaction(async (tx) => {
        // Trava o componente: dois pedidos ao mesmo tempo não conseguem pegar a mesma peça
        const component = await lockComponent(tx, data.componentId, visible);
        const available = component.quantity - component.onLoan;
        if (data.quantity > available) {
          throw businessRule(`Só há ${available} unidade(s) de ${component.name} disponível(is).`);
        }

        const [loan] = await tx
          .insert(loans)
          .values({
            componentId: component.id,
            userId,
            quantity: data.quantity,
            purpose: data.purpose,
            dueAt: new Date(Date.now() + data.days * 86_400_000),
          })
          .returning({ id: loans.id });
        return loan!.id;
      });

      // Busca só o empréstimo criado (antes carregava o histórico inteiro do usuário)
      const [created] = await listLoans(db, { id: loanId });
      return reply.status(201).header('location', `/api/loans/${loanId}`).send(created);
    });

    app.post('/loans/:id/return', async (request) => {
      const { id } = idParam.parse(request.params);
      const { quantity } = returnSchema.parse(request.body);

      const returnedId = await db.transaction(async (tx) => {
        // Trava o empréstimo: duas devoluções ao mesmo tempo não podem somar mais do que foi levado
        const [loan] = await tx.select().from(loans).where(eq(loans.id, id)).for('update');
        if (!loan) throw notFound('Empréstimo');
        if (!can(request.user, 'returnAnyLoan') && loan.userId !== Number(request.user.sub)) throw forbidden();
        if (loan.returnedAt) throw businessRule('Este empréstimo já foi devolvido.');

        const returning = quantity ?? loan.quantity;
        if (returning > loan.quantity) throw businessRule(`Só falta devolver ${loan.quantity} unidade(s) deste empréstimo.`);

        const returnedAt = new Date();
        if (returning === loan.quantity) {
          await tx.update(loans).set({ returnedAt }).where(eq(loans.id, id));
          return id;
        }
        // O que ainda está com a pessoa continua no mesmo empréstimo; o que voltou vira uma linha do histórico
        await tx.update(loans).set({ quantity: loan.quantity - returning }).where(eq(loans.id, id));
        const { componentId, userId, purpose, borrowedAt, dueAt, renewals } = loan;
        const [returned] = await tx
          .insert(loans)
          .values({ componentId, userId, purpose, borrowedAt, dueAt, renewals, quantity: returning, returnedAt })
          .returning({ id: loans.id });
        return returned!.id;
      });

      const [result] = await listLoans(db, { id: returnedId });
      return result;
    });

    // Quem pode pegar a peça já conseguiria devolver e pegar de novo: estender o próprio prazo não dá mais acesso
    app.post('/loans/:id/renew', { onRequest: [app.requirePermission('borrow')] }, async (request) => {
      const { id } = idParam.parse(request.params);
      const { days } = renewSchema.parse(request.body);
      const visible = await visibleStocks(db, request.user);

      await db.transaction(async (tx) => {
        const [loan] = await tx.select().from(loans).where(eq(loans.id, id)).for('update');
        if (!loan) throw notFound('Empréstimo');
        if (request.user.role !== 'captain' && loan.userId !== Number(request.user.sub)) throw forbidden();
        if (loan.returnedAt) throw businessRule('Este empréstimo já foi devolvido.');
        const [component] = await tx.select().from(components).where(eq(components.id, loan.componentId));
        if (visible && !visible.includes(component!.stockId)) {
          throw businessRule('Você não tem mais acesso ao estoque desta peça. Fale com um capitão.');
        }

        const dueAt = new Date(Date.now() + days * 86_400_000);
        if (dueAt <= loan.dueAt) throw businessRule('O prazo atual já vai além disso. Escolha mais dias.');
        await tx.update(loans).set({ dueAt, renewals: loan.renewals + 1 }).where(eq(loans.id, id));
      });

      const [renewed] = await listLoans(db, { id });
      return renewed;
    });

    // ---------- Painel ----------

    app.get('/dashboard', async (request) => {
      const all = await listComponents(db, { visible: await visibleStocks(db, request.user) });
      const open = await listLoans(db, { status: 'open' });
      const userId = Number(request.user.sub);
      return {
        components: all.length,
        itemsInStock: all.reduce((sum, c) => sum + c.available, 0),
        lowStock: all.filter((c) => c.lowStock),
        openLoans: open.length,
        overdueLoans: can(request.user, 'viewAllLoans') ? open.filter((l) => l.overdue) : [],
        myLoans: open.filter((l) => l.user.id === userId),
      };
    });
  };
}
