import { describe, expect, it } from 'vitest';

import { componentSchema, describeError, loanSchema, loginSchema, newMemberSchema } from './index';

describe('loginSchema', () => {
  it('normalizes the e-mail before validating', () => {
    const parsed = loginSchema.parse({ email: '  Capitao@Equipe.COM ', password: 'x' });
    expect(parsed.email).toBe('capitao@equipe.com');
  });

  it('rejects an invalid e-mail and an empty password', () => {
    const result = loginSchema.safeParse({ email: 'not-an-email', password: '' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(['email', 'password']);
  });
});

describe('newMemberSchema', () => {
  const base = { name: 'Ana Souza', email: 'ana@equipe.com', password: 'robo2026' };

  it('defaults the role to member', () => {
    expect(newMemberSchema.parse(base).role).toBe('member');
  });

  it.each(['curta1', 'somenteletras', '12345678'])('rejects weak password %s', (password) => {
    expect(newMemberSchema.safeParse({ ...base, password }).success).toBe(false);
  });
});

describe('componentSchema', () => {
  const base = {
    stockId: '1',
    name: 'Sensor ultrassônico',
    sku: 'hc-sr04',
    category: 'sensor',
    quantity: '12',
    minQuantity: '4',
    location: 'Gaveta A3',
  };

  it('uppercases the SKU and coerces form strings to numbers', () => {
    const parsed = componentSchema.parse(base);
    expect(parsed.sku).toBe('HC-SR04');
    expect(parsed.quantity).toBe(12);
    expect(parsed.minQuantity).toBe(4);
  });

  it.each([
    ['missing stock', { stockId: undefined }],
    ['unknown category', { category: 'drone' }],
    ['negative stock', { quantity: -1 }],
    ['fractional stock', { quantity: 1.5 }],
    ['SKU with spaces', { sku: 'HC SR04' }],
    ['empty location', { location: '   ' }],
  ])('rejects %s', (_, override) => {
    expect(componentSchema.safeParse({ ...base, ...override }).success).toBe(false);
  });
});

describe('mensagens de erro', () => {
  it('são em português e dizem qual campo corrigir', () => {
    const result = componentSchema.safeParse({ sku: 'x', category: 'sensor', name: 'Bateria', quantity: 1, minQuantity: 0 });
    const details: Record<string, string[]> = {};
    for (const issue of result.error!.issues) (details[issue.path.join('.')] ??= []).push(issue.message);
    const message = describeError({ error: 'Dados inválidos.', details });

    expect(message).toContain('Estoque: Escolha um estoque');
    expect(message).toContain('Código (SKU): Use de 3 a 20');
    expect(message).toMatch(/Onde fica guardado: .*inválid/);
    expect(describeError({ error: 'Só há 2 unidades.' })).toBe('Só há 2 unidades.');
  });
});

describe('loanSchema', () => {
  const base = { componentId: 1, quantity: 2, purpose: 'Robô de sumô', days: 7 };

  it('accepts a loan between 1 and 60 days', () => {
    expect(loanSchema.safeParse({ ...base, days: 1 }).success).toBe(true);
    expect(loanSchema.safeParse({ ...base, days: 60 }).success).toBe(true);
  });

  it.each([0, 61])('rejects a loan of %i days', (days) => {
    expect(loanSchema.safeParse({ ...base, days }).success).toBe(false);
  });

  it('rejects a component id above the PostgreSQL integer range', () => {
    expect(loanSchema.safeParse({ ...base, componentId: 2_147_483_647 }).success).toBe(true);
    expect(loanSchema.safeParse({ ...base, componentId: 2_147_483_648 }).success).toBe(false);
  });

  it('requires at least one unit', () => {
    expect(loanSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
  });
});
