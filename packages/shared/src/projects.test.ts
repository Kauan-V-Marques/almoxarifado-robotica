import { describe, expect, it } from 'vitest';

import { demoRobotStl, fileNameSchema, type Project, type ProjectItem, projectItemSchema, shortagesOf, totalOf, withShortages } from './index';

const raw = (id: number, projectId: number, quantity: number, componentId: number | null = 1, inStock: number | null = 10) => ({
  id, projectId, componentId, quantity, inStock, name: 'Bateria', stockName: 'Sumô', category: 'bateria' as const, weightG: 50, price: null,
});

describe('peças que faltam', () => {
  it('atende primeiro o projeto mais antigo, em qualquer ordem que venham', () => {
    const items = withShortages([raw(3, 9, 4), raw(1, 2, 8), raw(2, 5, 1), raw(4, 9, 7, null, null)]);
    expect([2, 5, 9].map((id) => items.get(id)![0]!.missing)).toEqual([0, 0, 3]);
    expect(items.get(9)![1]!.missing).toBe(0);
  });

  it('junta por peça e diz os projetos', () => {
    const items = withShortages([raw(1, 1, 11), raw(2, 2, 2)]);
    const project = (id: number) => ({ id, name: `Robô ${id}`, items: items.get(id)! }) as Project;
    expect(shortagesOf([project(2), project(1)])).toEqual([
      { componentId: 1, name: 'Bateria', missing: 3, projects: [{ id: 2, name: 'Robô 2', missing: 2 }, { id: 1, name: 'Robô 1', missing: 1 }] },
    ]);
  });
});

describe('dados do projeto', () => {
  it('soma o que tem peso e conta o que não tem', () => {
    const items = [{ quantity: 2, weightG: 10.05 }, { quantity: 1, weightG: null }] as ProjectItem[];
    expect(totalOf(items, 'weightG')).toEqual({ total: 20.1, unknown: 1 });
  });

  it('separa peça do estoque de peso avulso', () => {
    expect(projectItemSchema.parse({ componentId: 3, quantity: '2' })).toEqual({ componentId: 3, quantity: 2 });
    expect(projectItemSchema.parse({ name: 'Peso plástico', weightG: '120' })).toEqual({ name: 'Peso plástico', weightG: 120, quantity: 1 });
    expect(projectItemSchema.safeParse({ name: 'Plástico' }).success).toBe(false);
    expect(projectItemSchema.safeParse({ componentId: 3, quantity: '1,5' }).success).toBe(false);
  });

  it.each([
    ['Montagem final.F3D', true],
    ['peça.sldprt', true],
    ['robo.stl', true],
    ['virus.exe', false],
    ['pagina.html', false],
    ['../segredo.stl', false],
    ['stl', false],
  ])('arquivo %s: %s', (name, ok) => expect(fileNameSchema.safeParse(name).success).toBe(ok));

  it('o modelo de exemplo é um STL binário do tamanho certo', () => {
    const data = demoRobotStl();
    expect(data.length).toBe(84 + new DataView(data.buffer).getUint32(80, true) * 50);
  });
});
