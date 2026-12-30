import type { Permission } from '@almox/shared';
import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['captain', 'member']);
/** signup: confirma o e-mail e só então cria a conta. reset: define uma senha nova. */
export const emailTokenKindEnum = pgEnum('email_token_kind', ['signup', 'reset']);
export const categoryEnum = pgEnum('category', [
  'sensor',
  'motor',
  'controlador',
  'bateria',
  'eletronica',
  'mecanica',
  'ferramenta',
]);

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 80 }).notNull(),
    email: varchar('email', { length: 120 }).notNull(),
    // Nula em quem só entra com o Google
    passwordHash: text('password_hash'),
    // Identificador permanente da conta Google (claim "sub"); o e-mail pode mudar, ele não
    googleSub: varchar('google_sub', { length: 255 }),
    role: roleEnum('role').notNull().default('member'),
    // Só valem para membros: o capitão pode tudo
    permissions: text('permissions')
      .array()
      .$type<Permission[]>()
      .notNull()
      .default(sql`'{borrow,viewAllStocks}'::text[]`),
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    // Conta apagada que tem histórico: a linha fica, sem os dados pessoais, para os empréstimos não sumirem
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email), uniqueIndex('users_google_sub_unique').on(t.googleSub)],
);

/** Uma linha só: configurações da equipe */
export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    defaultPermissions: text('default_permissions')
      .array()
      .$type<Permission[]>()
      .notNull()
      .default(sql`'{borrow,viewAllStocks}'::text[]`),
  },
  (t) => [check('settings_single_row', sql`${t.id} = 1`)],
);

// Guardamos só o hash do refresh token: se o banco vazar, os tokens não servem para nada
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('refresh_tokens_hash_unique').on(t.tokenHash)],
);

// Links enviados por e-mail. Também só o hash; cada link vale uma vez e por pouco tempo.
// No cadastro, nome e senha esperam aqui: a conta só passa a existir com o e-mail confirmado.
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: serial('id').primaryKey(),
    kind: emailTokenKindEnum('kind').notNull(),
    email: varchar('email', { length: 120 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    name: varchar('name', { length: 80 }),
    passwordHash: text('password_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex('email_tokens_hash_unique').on(t.tokenHash), index('email_tokens_email_idx').on(t.email)],
);

export const stocks = pgTable(
  'stocks',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 40 }).notNull(),
  },
  // "Sumô" e "sumô" são o mesmo estoque
  (t) => [uniqueIndex('stocks_name_unique').on(sql`lower(${t.name})`)],
);

/** Categorias da equipe de cada pessoa: as mesmas dos estoques, e pode ser mais de uma */
export const userStocks = pgTable(
  'user_stocks',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    stockId: integer('stock_id')
      .notNull()
      .references(() => stocks.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.stockId] }), index('user_stocks_stock_idx').on(t.stockId)],
);

export const components = pgTable(
  'components',
  {
    id: serial('id').primaryKey(),
    stockId: integer('stock_id')
      .notNull()
      .references(() => stocks.id),
    name: varchar('name', { length: 80 }).notNull(),
    sku: varchar('sku', { length: 20 }).notNull(),
    category: categoryEnum('category').notNull(),
    quantity: integer('quantity').notNull(),
    minQuantity: integer('min_quantity').notNull().default(0),
    location: varchar('location', { length: 40 }).notNull(),
    // De uma unidade, e opcionais
    weightG: numeric('weight_g', { precision: 12, scale: 2, mode: 'number' }),
    price: numeric('price', { precision: 12, scale: 2, mode: 'number' }),
    dimensions: varchar('dimensions', { length: 60 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // A mesma peça pode existir em mais de um estoque
    uniqueIndex('components_stock_sku_unique').on(t.stockId, t.sku),
    check('components_quantity_non_negative', sql`${t.quantity} >= 0`),
    check('components_min_quantity_non_negative', sql`${t.minQuantity} >= 0`),
  ],
);

export const loans = pgTable(
  'loans',
  {
    id: serial('id').primaryKey(),
    componentId: integer('component_id')
      .notNull()
      .references(() => components.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    quantity: integer('quantity').notNull(),
    purpose: varchar('purpose', { length: 120 }).notNull(),
    borrowedAt: timestamp('borrowed_at', { withTimezone: true }).notNull().defaultNow(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
  },
  (t) => [
    index('loans_open_idx').on(t.componentId).where(sql`${t.returnedAt} is null`),
    index('loans_user_idx').on(t.userId),
    check('loans_quantity_positive', sql`${t.quantity} > 0`),
  ],
);
