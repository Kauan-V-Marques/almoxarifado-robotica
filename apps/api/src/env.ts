import { z } from 'zod';

/** Comma-separated list of origins, e.g. "http://localhost:5173, https://app.example". */
const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(z.string().regex(/^https?:\/\/[^\s/]+$/, 'cada origem precisa ser http(s)://host[:porta], sem caminho'))
      .min(1),
  );

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL precisa começar com postgres:// ou postgresql://')
    .default('postgres://almox:almox@localhost:5432/almox'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa de pelo menos 32 caracteres'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3333),
  // Antes "a, b" virava [" b"] e o navegador recusava a segunda origem
  CORS_ORIGIN: originList.default(['http://localhost:5173']),
  // Tentativas de login por minuto por IP (proteção contra força bruta)
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  // Atrás de um proxy (nginx, Ingress): o IP do cliente vem do X-Forwarded-For
  TRUST_PROXY: z.stringbool().default(false),
  // Com o banco vazio, carrega a equipe de exemplo (docker compose, Kubernetes de teste)
  SEED_DEMO: z.stringbool().default(false),
  // Pasta com o build do front (vite build): a API também serve o site, num único serviço
  // (deploy gratuito em PaaS como o Render). Sem ela, o front fica no nginx ou no Vite.
  WEB_DIST_DIR: z.string().trim().min(1).optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Variável definida como "" (comum em docker compose e .env) conta como não definida
  const defined = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined && value !== ''));
  const parsed = envSchema.safeParse(defined);
  if (!parsed.success) {
    throw new Error(`Configuração inválida: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
