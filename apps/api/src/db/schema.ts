import type { Permission } from '@almox/shared';
import { sql } from 'drizzle-orm';
import { check, customType, index, integer, numeric, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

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
      .default(sql`'{borrow,viewAllStocks,viewProjects}'::text[]`),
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
      .default(sql`'{borrow,viewAllStocks,viewProjects}'::text[]`),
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

/** Foto da peça, uma só. O id muda a cada troca, e com ele o endereço da imagem. */
export const componentPhotos = pgTable(
  'component_photos',
  {
    id: serial('id').primaryKey(),
    componentId: integer('component_id')
      .notNull()
      .references(() => components.id, { onDelete: 'cascade' }),
    size: integer('size').notNull(),
    data: bytea('data').notNull(),
  },
  (t) => [uniqueIndex('component_photos_component_unique').on(t.componentId)],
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
    /** Quantas vezes o prazo foi estendido */
    renewals: integer('renewals').notNull().default(0),
  },
  (t) => [
    index('loans_open_idx').on(t.componentId).where(sql`${t.returnedAt} is null`),
    index('loans_user_idx').on(t.userId),
    check('loans_quantity_positive', sql`${t.quantity} > 0`),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 60 }).notNull(),
    description: varchar('description', { length: 1000 }).notNull().default(''),
    weightLimitG: numeric('weight_limit_g', { precision: 12, scale: 2, mode: 'number' }),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('projects_name_unique').on(sql`lower(${t.name})`)],
);

/** Peça do estoque (component_id) ou peso avulso (name + weight_g), nunca os dois */
export const projectItems = pgTable(
  'project_items',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    componentId: integer('component_id').references(() => components.id),
    name: varchar('name', { length: 80 }),
    weightG: numeric('weight_g', { precision: 12, scale: 2, mode: 'number' }),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    uniqueIndex('project_items_component_unique').on(t.projectId, t.componentId),
    index('project_items_component_idx').on(t.componentId),
    check('project_items_quantity_positive', sql`${t.quantity} > 0`),
    check('project_items_one_kind', sql`(${t.componentId} is null) = (${t.name} is not null and ${t.weightG} is not null)`),
  ],
);

export const fileKindEnum = pgEnum('file_kind', ['image', 'file']);

export const projectFiles = pgTable(
  'project_files',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** image: a foto do projeto, uma só */
    kind: fileKindEnum('kind').notNull(),
    name: varchar('name', { length: 150 }).notNull(),
    size: integer('size').notNull(),
    uploadedBy: integer('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('project_files_project_idx').on(t.projectId),
    uniqueIndex('project_files_image_unique').on(t.projectId).where(sql`${t.kind} = 'image'`),
  ],
);

/**
 * O conteúdo dos arquivos, em pedaços de 1 MB: enviar e baixar não põe o arquivo inteiro na memória.
 * No banco porque o disco do plano grátis do Render é apagado a cada publicação.
 */
export const fileChunks = pgTable(
  'file_chunks',
  {
    fileId: integer('file_id')
      .notNull()
      .references(() => projectFiles.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    data: bytea('data').notNull(),
  },
  (t) => [primaryKey({ columns: [t.fileId, t.position] })],
);
