import { describe, expect, it } from 'vitest';

import { componentSchema, formatPrice, formatWeight, parseDecimal, parsePrice, parseWeight } from './index';

describe('números do jeito brasileiro', () => {
  it.each([
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['1.200', 1200],
    ['0.125', 0.125],
    ['1.250,75', 1250.75],
    ['10k', null],
    ['', null],
  ])('%s: %s', (text, expected) => expect(parseDecimal(text)).toBe(expected));

  it('peso com unidade vira gramas, e preço aceita R$', () => {
    expect(['25', '25 g', '1,2 kg', '0,3kg', '500 mg', '3 cm', 'leve'].map(parseWeight)).toEqual([25, 25, 1200, 300, 0.5, null, null]);
    expect(['R$ 1.299,90', '39.9', 'grátis'].map(parsePrice)).toEqual([1299.9, 39.9, null]);
  });

  it('mostra gramas ou quilos conforme o tamanho', () => {
    expect([2.55, 48, 1250].map(formatWeight)).toEqual(['2,55 g', '48 g', '1,25 kg']);
    expect(formatPrice(1299.9)).toBe('R$ 1.299,90');
  });
});

describe('campos opcionais do componente', () => {
  const base = { stockId: 1, name: 'Motor', sku: 'MOT', category: 'motor', quantity: 1, minQuantity: 0, location: 'B2' };

  it('omitido não aparece (não muda nada); vazio vira null (apaga)', () => {
    expect(componentSchema.parse(base)).not.toHaveProperty('weightG');
    expect(componentSchema.parse({ ...base, weightG: ' ', price: '', dimensions: '' })).toMatchObject({ weightG: null, price: null, dimensions: null });
    expect(componentSchema.parse({ ...base, weightG: 12.5, price: 'R$ 9,90' })).toMatchObject({ weightG: 12.5, price: 9.9 });
  });

  it('recusa texto e negativo dizendo o campo', () => {
    const result = componentSchema.safeParse({ ...base, weightG: 'leve', price: '-1' });
    expect(result.error!.issues.map((issue) => issue.path[0])).toEqual(['weightG', 'price']);
  });
});
