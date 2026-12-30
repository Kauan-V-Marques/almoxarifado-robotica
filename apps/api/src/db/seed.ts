import { demoRobotStl, DEFAULT_STOCKS } from '@almox/shared';

import { hashPassword } from '../auth/password.js';
import type { Database } from './client.js';
import {
  components,
  emailTokens,
  fileChunks,
  loans,
  projectFiles,
  projectItems,
  projects,
  refreshTokens,
  settings,
  stocks,
  users,
  userStocks,
} from './schema.js';

export const DEMO_PASSWORD = 'robotica123';

const DAY = 86_400_000;

/** Equipe e almoxarifado fictícios para testar a aplicação. */
export async function seed(db: Database) {
  await db.delete(loans);
  await db.delete(refreshTokens);
  await db.delete(emailTokens);
  await db.delete(settings);
  await db.delete(projects);
  await db.delete(components);
  await db.delete(stocks);
  await db.delete(users);

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const [captain, ana, bruno] = await db
    .insert(users)
    .values([
      { name: 'Capitã Demo', email: 'capitao@almox.dev', role: 'captain', passwordHash },
      { name: 'Ana Souza', email: 'ana@almox.dev', role: 'member', passwordHash },
      { name: 'Bruno Lima', email: 'bruno@almox.dev', role: 'member', passwordHash },
    ])
    .returning();

  const stockRows = await db.insert(stocks).values(DEFAULT_STOCKS.map((name) => ({ name }))).returning();
  const stock = (name: (typeof DEFAULT_STOCKS)[number]) => stockRows.find((s) => s.name === name)!.id;

  await db.insert(userStocks).values([
    { userId: ana!.id, stockId: stock('Seguidor de linha') },
    { userId: ana!.id, stockId: stock('Eletrônica') },
    { userId: bruno!.id, stockId: stock('Sumô') },
  ]);

  const items = await db
    .insert(components)
    .values([
      { name: 'Sensor de refletância QTR-8A', sku: 'SEN-QTR8A', stockId: stock('Seguidor de linha'), category: 'sensor', quantity: 6, minQuantity: 2, location: 'Gaveta A1', weightG: 3.1, price: 89.9, dimensions: '75 x 13 x 3 mm' },
      { name: 'Sensor ultrassônico HC-SR04', sku: 'SEN-HCSR04', stockId: stock('Eletrônica'), category: 'sensor', quantity: 10, minQuantity: 4, location: 'Gaveta A1', weightG: 8.5, price: 14.9, dimensions: '45 x 20 x 15 mm' },
      { name: 'Motor N20 1000 rpm', sku: 'MOT-N20-1K', stockId: stock('Seguidor de linha'), category: 'motor', quantity: 12, minQuantity: 4, location: 'Gaveta B2', weightG: 10, price: 39.9, dimensions: '26 x 12 x 10 mm' },
      { name: 'Ponte H TB6612FNG', sku: 'DRV-TB6612', stockId: stock('Eletrônica'), category: 'eletronica', quantity: 5, minQuantity: 2, location: 'Gaveta C1', weightG: 2.5, price: 24.9, dimensions: '20 x 20 mm' },
      { name: 'ESP32 DevKit V1', sku: 'MCU-ESP32', stockId: stock('Eletrônica'), category: 'controlador', quantity: 4, minQuantity: 2, location: 'Armário 1', weightG: 9.8, price: 44.9, dimensions: '52 x 28 x 13 mm' },
      { name: 'Arduino Nano', sku: 'MCU-NANO', stockId: stock('Eletrônica'), category: 'controlador', quantity: 6, minQuantity: 2, location: 'Armário 1', weightG: 7, price: 29.9, dimensions: '45 x 18 mm' },
      { name: 'Bateria LiPo 2S 850 mAh', sku: 'BAT-2S-850', stockId: stock('Sumô'), category: 'bateria', quantity: 4, minQuantity: 3, location: 'Caixa antichamas', weightG: 48, price: 79.9, dimensions: '56 x 30 x 16 mm' },
      { name: 'Roda de silicone 34 mm', sku: 'MEC-RODA34', stockId: stock('Sumô'), category: 'mecanica', quantity: 16, minQuantity: 4, location: 'Gaveta D3', weightG: 12.5, price: 18, dimensions: '34 x 19 mm' },
      { name: 'Ferro de solda 60 W', sku: 'FER-SOLDA60', stockId: stock('Eletrônica'), category: 'ferramenta', quantity: 3, minQuantity: 1, location: 'Bancada' },
    ])
    .returning();

  const bySku = Object.fromEntries(items.map((c) => [c.sku, c]));
  const now = Date.now();
  await db.insert(loans).values([
    { componentId: bySku['MCU-ESP32']!.id, userId: ana!.id, quantity: 2, purpose: 'Seguidor de linha novo', borrowedAt: new Date(now - 3 * DAY), dueAt: new Date(now + 4 * DAY) },
    { componentId: bySku['BAT-2S-850']!.id, userId: bruno!.id, quantity: 2, purpose: 'Testes do sumô 500 g', borrowedAt: new Date(now - 10 * DAY), dueAt: new Date(now - 2 * DAY) },
    { componentId: bySku['SEN-QTR8A']!.id, userId: captain!.id, quantity: 1, purpose: 'Calibração da barra de sensores', borrowedAt: new Date(now - 1 * DAY), dueAt: new Date(now + 6 * DAY) },
    { componentId: bySku['MOT-N20-1K']!.id, userId: bruno!.id, quantity: 2, purpose: 'Troca de motores', borrowedAt: new Date(now - 20 * DAY), dueAt: new Date(now - 13 * DAY), returnedAt: new Date(now - 14 * DAY) },
  ]);

  const [trovao, linha] = await db
    .insert(projects)
    .values([
      { name: 'Trovão', description: 'Sumô de 500 g, tração nas quatro rodas.', weightLimitG: 500, createdBy: captain!.id },
      { name: 'Risca-faca', description: 'Seguidor de linha com turbina.', createdBy: ana!.id },
      { name: 'Trovão 2', description: 'Reserva do Trovão para a próxima temporada.', weightLimitG: 500, createdBy: captain!.id },
    ])
    .returning();
  const spare = linha!.id + 1;
  const uses = (projectId: number, sku: string, quantity: number) => ({ projectId, componentId: bySku[sku]!.id, quantity });
  await db.insert(projectItems).values([
    uses(trovao!.id, 'BAT-2S-850', 2),
    uses(trovao!.id, 'MEC-RODA34', 4),
    uses(trovao!.id, 'MOT-N20-1K', 4),
    uses(trovao!.id, 'DRV-TB6612', 2),
    uses(trovao!.id, 'MCU-ESP32', 1),
    { projectId: trovao!.id, name: 'Plástico da impressão', weightG: 145, quantity: 1 },
    { projectId: trovao!.id, name: 'Parafusos e fios', weightG: 32, quantity: 1 },
    uses(linha!.id, 'SEN-QTR8A', 1),
    uses(linha!.id, 'MOT-N20-1K', 2),
    uses(linha!.id, 'MCU-NANO', 1),
    { projectId: linha!.id, name: 'Chassi de fibra', weightG: 28, quantity: 1 },
    uses(spare, 'BAT-2S-850', 3),
    uses(spare, 'MOT-N20-1K', 4),
    uses(spare, 'MCU-ESP32', 1),
  ]);
  const model = Buffer.from(demoRobotStl());
  const [file] = await db
    .insert(projectFiles)
    .values({ projectId: trovao!.id, kind: 'file', name: 'trovao-montagem.stl', size: model.length, uploadedBy: captain!.id })
    .returning();
  await db.insert(fileChunks).values({ fileId: file!.id, position: 0, data: model });

  return { users: 3, components: items.length, loans: 4, password: DEMO_PASSWORD };
}
