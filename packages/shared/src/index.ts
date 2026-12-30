// Regras de validação usadas tanto pela API quanto pelos formulários do front-end.
import { z } from 'zod';
import pt from 'zod/v4/locales/pt.js';

import { parsedNumber, weightSchema } from './fields';
import { parsePrice } from './measures';

// Mensagens padrão em português, para as regras sem mensagem própria
z.config(pt());

export const ROLES = ['captain', 'member'] as const;
export type Role = (typeof ROLES)[number];

/** O que um capitão pode liberar para um membro. Capitães podem tudo; administrar contas é só deles. */
export const PERMISSIONS = {
  borrow: 'Pegar peças emprestadas',
  viewAllStocks: 'Ver os estoques de todas as categorias',
  createComponents: 'Cadastrar componentes',
  editComponents: 'Editar componentes',
  manageStocks: 'Criar, renomear e excluir estoques',
  viewAllLoans: 'Ver os empréstimos de todos',
  returnAnyLoan: 'Registrar a devolução de outras pessoas',
  viewProjects: 'Ver os projetos',
  editProjects: 'Criar e editar projetos',
  downloadFiles: 'Baixar os arquivos dos projetos',
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const permissionKeys = Object.keys(PERMISSIONS) as [Permission, ...Permission[]];
/** O que uma conta nova pode, enquanto os capitães não mudam */
export const DEFAULT_PERMISSIONS: Permission[] = ['borrow', 'viewAllStocks', 'viewProjects'];
export const permissionsSchema = z.array(z.enum(permissionKeys)).transform((list) => [...new Set(list)]);

export const can = (user: { role: Role; permissions: Permission[] } | null, permission: Permission) =>
  user !== null && (user.role === 'captain' || user.permissions.includes(permission));

export const CATEGORIES = {
  sensor: 'Sensor',
  motor: 'Motor e redução',
  controlador: 'Microcontrolador',
  bateria: 'Bateria',
  eletronica: 'Eletrônica',
  mecanica: 'Mecânica',
  ferramenta: 'Ferramenta',
} as const;
export type Category = keyof typeof CATEGORIES;
const categoryKeys = Object.keys(CATEGORIES) as [Category, ...Category[]];

// Limpa espaços e maiúsculas antes de validar o formato
const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido').max(120, 'E-mail muito longo'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha'),
});
export type LoginInput = z.infer<typeof loginSchema>;

const personName = z.string().trim().min(3, 'Nome muito curto').max(80);
const newPassword = z
  .string()
  .min(8, 'Mínimo de 8 caracteres')
  .max(200, 'Máximo de 200 caracteres')
  .regex(/[A-Za-z]/, 'Use pelo menos uma letra')
  .regex(/\d/, 'Use pelo menos um número');

export const registerSchema = z.object({ name: personName, email, password: newPassword });
export type RegisterInput = z.input<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;

const linkToken = z.string().min(1, 'Link inválido').max(200);
export const confirmEmailSchema = z.object({ token: linkToken });
export const resetPasswordSchema = z.object({ token: linkToken, password: newPassword });

/** Formulário de senha nova: a repetição só existe na tela. */
export const newPasswordFormSchema = z
  .object({ password: newPassword, confirmation: z.string() })
  .refine((data) => data.password === data.confirmation, {
    path: ['confirmation'],
    message: 'As senhas não são iguais',
  });
export type NewPasswordForm = z.infer<typeof newPasswordFormSchema>;

/** O que está ligado no servidor: a tela só mostra o que funciona. */
export interface AuthConfig {
  google: boolean;
  email: boolean;
}

export const newMemberSchema = z.object({
  name: personName,
  email,
  password: newPassword,
  role: z.enum(ROLES).default('member'),
});
export type NewMemberInput = z.input<typeof newMemberSchema>;

// Os ids são "serial" (inteiro de 32 bits): um valor maior faria o PostgreSQL falhar com erro 500
const MAX_ID = 2_147_483_647;
export const idSchema = z.coerce.number().int().positive().max(MAX_ID, 'Id fora do intervalo');

/** Estoques que já vêm criados; os capitães podem criar outros, renomear e excluir. */
export const DEFAULT_STOCKS = [
  'Eletrônica',
  'Seguidor de linha',
  'Combate',
  'Hockey',
  'Sumô',
  'Sumô Jr',
  'Gestão',
] as const;

export const stockSchema = z.object({ name: z.string().trim().min(2, 'Nome muito curto').max(40, 'Nome muito longo') });
export type StockInput = z.input<typeof stockSchema>;

/** O capitão muda o papel, as permissões e as categorias (estoques) de uma conta, bloqueia ou desbloqueia. */
export const memberUpdateSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    blocked: z.boolean().optional(),
    stockIds: z.array(idSchema).max(100).optional(),
    permissions: permissionsSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), 'Nada para alterar');
export type MemberUpdate = z.infer<typeof memberUpdateSchema>;

const priceSchema = parsedNumber(parsePrice, '12,90', 1_000_000);
const dimensionsSchema = z
  .string()
  .trim()
  .max(60, 'No máximo 60 caracteres')
  .nullable()
  .transform((text) => text || null);

export const componentSchema = z.object({
  stockId: z.coerce.number('Escolha um estoque').int().positive('Escolha um estoque').max(MAX_ID),
  name: z.string().trim().min(2, 'Nome muito curto').max(80),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Use de 3 a 20 letras, números ou hífen'),
  category: z.enum(categoryKeys, 'Escolha uma categoria'),
  quantity: z.coerce.number().int('Use um número inteiro').min(0, 'Não pode ser negativo').max(10_000),
  minQuantity: z.coerce.number().int('Use um número inteiro').min(0, 'Não pode ser negativo').max(10_000),
  location: z.string().trim().min(1, 'Informe onde fica guardado').max(40),
  // Opcionais: quem não manda o campo deixa como está; mandar vazio apaga
  weightG: weightSchema.optional(),
  price: priceSchema.optional(),
  dimensions: dimensionsSchema.optional(),
});
export type ComponentInput = z.input<typeof componentSchema>;

export const loanSchema = z.object({
  componentId: idSchema,
  quantity: z.coerce.number().int('Use um número inteiro').positive('Pelo menos 1'),
  purpose: z.string().trim().min(3, 'Diga para que vai usar').max(120),
  days: z.coerce.number().int().min(1, 'Mínimo de 1 dia').max(60, 'Máximo de 60 dias'),
});
export type LoanInput = z.input<typeof loanSchema>;

/** Mais prazo: os dias contam a partir de hoje, como num empréstimo novo */
export const renewSchema = loanSchema.pick({ days: true });

/** Devolver só uma parte: sem corpo ou sem quantidade, devolve tudo */
export const returnSchema = z
  .object({ quantity: loanSchema.shape.quantity.optional() })
  .nullish()
  .transform((data) => data ?? {});

// Formatos de resposta da API
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  permissions: Permission[];
}

/** Conta como o capitão vê na tela Membros */
export interface Member extends User {
  blocked: boolean;
  /** Capitão principal (CAPTAIN_EMAIL): ninguém bloqueia, rebaixa nem apaga */
  owner: boolean;
  openLoans: number;
  /** Categorias da equipe de que participa (as mesmas dos estoques) */
  stocks: { id: number; name: string }[];
}

export interface Stock {
  id: number;
  name: string;
  /** Quantos componentes diferentes estão guardados nele */
  components: number;
}

export interface ComponentItem {
  id: number;
  stockId: number;
  stockName: string;
  name: string;
  sku: string;
  category: Category;
  quantity: number;
  minQuantity: number;
  location: string;
  /** Peso de uma unidade, em gramas */
  weightG: number | null;
  /** Preço de uma unidade, em reais */
  price: number | null;
  /** Texto livre: "40 x 20 x 12 mm" */
  dimensions: string | null;
  /** null = sem foto; muda quando a foto é trocada */
  photoId: number | null;
  onLoan: number;
  available: number;
  lowStock: boolean;
}

export interface Loan {
  id: number;
  component: { id: number; name: string; sku: string; stockName: string };
  user: { id: number; name: string };
  quantity: number;
  purpose: string;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  /** Quantas vezes o prazo foi estendido */
  renewals: number;
  overdue: boolean;
}

export interface Dashboard {
  components: number;
  itemsInStock: number;
  lowStock: ComponentItem[];
  openLoans: number;
  overdueLoans: Loan[];
  myLoans: Loan[];
}

export interface ApiError {
  error: string;
  details?: Record<string, string[]>;
}

// ---------- Importação de planilha ----------

export const MAX_IMPORT_ROWS = 2000;

/** Uma linha da planilha. O que faltar fica como está na peça que já existe, ou ganha um padrão na nova. */
export const importRowSchema = z.object({
  /** Onde está na planilha, para as mensagens: "Sumô, linha 5" */
  ref: z.string().max(80),
  stock: stockSchema.shape.name,
  name: componentSchema.shape.name,
  quantity: componentSchema.shape.quantity,
  sku: componentSchema.shape.sku.optional(),
  category: componentSchema.shape.category.optional(),
  minQuantity: componentSchema.shape.minQuantity.optional(),
  location: componentSchema.shape.location.optional(),
  weightG: componentSchema.shape.weightG,
  price: componentSchema.shape.price,
  dimensions: componentSchema.shape.dimensions,
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z.object({
  rows: z.array(importRowSchema).min(1, 'A planilha não tem nenhuma peça').max(MAX_IMPORT_ROWS, `No máximo ${MAX_IMPORT_ROWS} linhas por vez`),
  /** true: só mostra o que aconteceria, sem gravar */
  dryRun: z.boolean().default(false),
});
export type ImportInput = z.input<typeof importSchema>;

export interface ImportResult {
  rows: { ref: string; action: 'create' | 'update' | 'same' | 'error'; sku: string; message?: string; duplicateOf?: string }[];
  /** Estoques que não existiam e são criados junto */
  newStocks: string[];
}

const FIELD_NAMES: Record<string, string> = {
  stockId: 'Estoque',
  componentId: 'Componente',
  name: 'Nome',
  sku: 'Código (SKU)',
  category: 'Categoria',
  quantity: 'Quantidade',
  minQuantity: 'Estoque mínimo',
  location: 'Onde fica guardado',
  weightG: 'Peso',
  price: 'Preço',
  dimensions: 'Medidas',
  description: 'Descrição',
  weightLimitG: 'Limite de peso',
  purpose: 'Para que vai usar',
  days: 'Prazo (dias)',
  email: 'E-mail',
  password: 'Senha',
  role: 'Papel',
};

/** Junta à mensagem o motivo de cada campo: "Dados inválidos." sozinho não diz o que corrigir. */
export function describeError({ error, details = {} }: ApiError): string {
  const reasons = Object.entries(details).map(([field, messages]) => {
    const name = FIELD_NAMES[field] ?? (field === '_' ? undefined : field);
    return name ? `${name}: ${messages.join('; ')}` : messages.join('; ');
  });
  return [error, ...reasons].join('\n');
}

export { guessCategory } from './guess-category';
export { type ImportContext, type ImportPlan, planImport, skuFromName } from './import';
export { formatPrice, formatWeight, parseDecimal, parsePrice, parseWeight } from './measures';
export { matchesSearch, normalizeName } from './normalize';
export { demoRobotStl } from './demo-robot';
export * from './projects';
