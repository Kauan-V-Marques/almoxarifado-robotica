// Regras de validação usadas tanto pela API quanto pelos formulários do front-end.
import { z } from 'zod';

export const ROLES = ['captain', 'member'] as const;
export type Role = (typeof ROLES)[number];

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

export const componentSchema = z.object({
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
});
export type ComponentInput = z.input<typeof componentSchema>;

// Os ids são "serial" (inteiro de 32 bits): um valor maior faria o PostgreSQL falhar com erro 500
const MAX_ID = 2_147_483_647;
export const idSchema = z.coerce.number().int().positive().max(MAX_ID, 'Id fora do intervalo');

export const loanSchema = z.object({
  componentId: idSchema,
  quantity: z.coerce.number().int('Use um número inteiro').positive('Pelo menos 1'),
  purpose: z.string().trim().min(3, 'Diga para que vai usar').max(120),
  days: z.coerce.number().int().min(1, 'Mínimo de 1 dia').max(60, 'Máximo de 60 dias'),
});
export type LoanInput = z.input<typeof loanSchema>;

// Formatos de resposta da API
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface ComponentItem {
  id: number;
  name: string;
  sku: string;
  category: Category;
  quantity: number;
  minQuantity: number;
  location: string;
  onLoan: number;
  available: number;
  lowStock: boolean;
}

export interface Loan {
  id: number;
  component: { id: number; name: string; sku: string };
  user: { id: number; name: string };
  quantity: number;
  purpose: string;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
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
