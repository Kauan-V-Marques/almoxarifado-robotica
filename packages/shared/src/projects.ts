// Projetos (robôs) da equipe: o que cada um usa, quanto pesa, o que falta no estoque e os arquivos dele.
import { z } from 'zod';

import { weightSchema } from './fields';
import type { Category } from './index';
import { parseDecimal } from './measures';

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** O navegador reduz a foto antes de enviar; isto é só o teto */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Nada que o navegador execute (html, svg, js...) */
export const FILE_EXTENSIONS = [
  ...['f3d', 'f3z', 'sldprt', 'sldasm', 'slddrw', 'step', 'stp', 'iges', 'igs', 'stl', 'obj', '3mf', 'dxf', 'dwg'],
  ...['gcode', 'ino', 'zip', 'pdf', 'png', 'jpg', 'jpeg', 'webp'],
] as const;

export const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
export const isStl = (name: string) => extensionOf(name) === 'stl';

export const fileNameSchema = z
  .string()
  .trim()
  .min(3, 'Nome de arquivo inválido')
  .max(150, 'Nome do arquivo muito longo')
  // Sem caracteres de controle nem separador de pasta
  .regex(/^[^\p{Cc}/\\]+$/u, 'Nome de arquivo inválido')
  .refine((name) => (FILE_EXTENSIONS as readonly string[]).includes(extensionOf(name)), {
    message: `Tipo de arquivo não aceito. Use ${FILE_EXTENSIONS.join(', ')}.`,
  });

export const projectSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(60, 'Nome muito longo'),
  description: z.string().trim().max(1000, 'No máximo 1000 caracteres').default(''),
  /** Limite da categoria (ex.: sumô de 500 g), para comparar com o peso */
  weightLimitG: weightSchema.default(null),
});
export type ProjectInput = z.input<typeof projectSchema>;

const quantity = z
  .union([z.number(), z.string().transform((text) => parseDecimal(text) ?? Number.NaN)])
  .pipe(z.number('Use um número inteiro').int('Use um número inteiro').min(1, 'Pelo menos 1').max(10_000));

/** Peça do estoque: o nome, o peso e o preço vêm sempre dela */
export const stockItemSchema = z.object({
  componentId: z.coerce.number('Escolha uma peça').int().positive('Escolha uma peça').max(2_147_483_647),
  quantity,
});
/** Peso avulso, que não está no estoque: "Plástico da impressão, 120 g" */
export const looseItemSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(80, 'Nome muito longo'),
  weightG: weightSchema.transform((value, ctx) => {
    if (value === null) ctx.addIssue({ code: 'custom', message: 'Informe o peso estimado' });
    return value ?? z.NEVER;
  }),
  quantity: quantity.default(1),
});
export const projectItemSchema = z.union([stockItemSchema, looseItemSchema]);
export type ProjectItemInput = z.input<typeof projectItemSchema>;
/** Numa peça do estoque só a quantidade muda */
export const projectItemUpdateSchema = looseItemSchema.partial().extend({ quantity: quantity.optional() });
export type ProjectItemUpdate = z.input<typeof projectItemUpdateSchema>;

export interface ProjectItem {
  id: number;
  /** null = peso avulso */
  componentId: number | null;
  name: string;
  stockName: string | null;
  category: Category | null;
  quantity: number;
  /** De uma unidade; null = ainda não informado no estoque */
  weightG: number | null;
  price: number | null;
  /** Quantas unidades faltam no estoque para este projeto */
  missing: number;
}

export interface ProjectFile {
  id: number;
  name: string;
  size: number;
  uploadedBy: string | null;
  createdAt: string;
}

export interface Project {
  id: number;
  name: string;
  description: string;
  weightLimitG: number | null;
  createdBy: string | null;
  createdAt: string;
  imageId: number | null;
  items: ProjectItem[];
  files: ProjectFile[];
}

export interface StorageUsage {
  usedBytes: number;
  limitBytes: number;
}

type RawItem = Omit<ProjectItem, 'missing'> & {
  projectId: number;
  /** Total da peça no estoque, com ou sem empréstimo; null no peso avulso */
  inStock: number | null;
};

/**
 * Reparte o estoque entre os projetos, do mais antigo para o mais novo: com 10 baterias e 11 projetos,
 * a que falta é a do último. Peça emprestada continua contando, porque ainda é da equipe.
 */
export function withShortages(items: RawItem[]): Map<number, ProjectItem[]> {
  const left = new Map<number, number>();
  const byProject = new Map<number, ProjectItem[]>();
  for (const { projectId, inStock, ...item } of [...items].sort((a, b) => a.projectId - b.projectId || a.id - b.id)) {
    let missing = 0;
    if (item.componentId !== null) {
      const available = left.get(item.componentId) ?? inStock ?? 0;
      missing = Math.max(0, item.quantity - available);
      left.set(item.componentId, Math.max(0, available - item.quantity));
    }
    byProject.set(projectId, [...(byProject.get(projectId) ?? []), { ...item, missing }]);
  }
  return byProject;
}

export interface Shortage {
  componentId: number;
  name: string;
  missing: number;
  projects: { id: number; name: string; missing: number }[];
}

/** O que comprar para montar todos os projetos, e para qual projeto falta cada peça */
export function shortagesOf(projects: Project[]): Shortage[] {
  const found = new Map<number, Shortage>();
  for (const project of projects) {
    for (const item of project.items) {
      if (item.componentId === null || item.missing === 0) continue;
      const shortage = found.get(item.componentId) ?? { componentId: item.componentId, name: item.name, missing: 0, projects: [] };
      shortage.missing += item.missing;
      shortage.projects.push({ id: project.id, name: project.name, missing: item.missing });
      found.set(item.componentId, shortage);
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Soma do que tem valor; `unknown` são as linhas que ficaram de fora por não ter */
export function totalOf(items: ProjectItem[], field: 'weightG' | 'price'): { total: number; unknown: number } {
  const known = items.filter((item) => item[field] !== null);
  const total = known.reduce((sum, item) => sum + item[field]! * item.quantity, 0);
  return { total: Math.round(total * 100) / 100, unknown: items.length - known.length };
}
