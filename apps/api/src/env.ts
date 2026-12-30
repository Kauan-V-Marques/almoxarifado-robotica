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

const optionalText = z.string().trim().min(1).optional();

const envSchema = z
  .object({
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
    // Commit publicado, preenchido pelo Render: é como se confere que a versão nova entrou no ar
    RENDER_GIT_COMMIT: optionalText,
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // Endereço público do site: vai nos links dos e-mails e na volta do login do Google.
    // No Render, RENDER_EXTERNAL_URL já vem preenchida.
    APP_URL: z
      .string()
      .regex(/^https?:\/\/[^\s/]+\/?$/, 'APP_URL precisa ser http(s)://host[:porta], sem caminho')
      .transform((value) => value.replace(/\/$/, ''))
      .default('http://localhost:5173'),
    // Quem tiver este e-mail (confirmado) é capitão: é assim que nasce o primeiro capitão
    CAPTAIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()).optional(),
    // Login com Google (Google Cloud -> Credenciais -> ID do cliente OAuth)
    GOOGLE_CLIENT_ID: optionalText,
    GOOGLE_CLIENT_SECRET: optionalText,
    // Envio de e-mail pela API HTTPS do Brevo (o plano grátis do Render bloqueia SMTP)
    BREVO_API_KEY: optionalText,
    MAIL_FROM: z.email().optional(),
    // Cadastros e pedidos de senha nova por hora, por IP
    EMAIL_RATE_LIMIT: z.coerce.number().int().positive().default(20),
    // Teto, em MB, para a soma dos arquivos dos projetos: ficam no banco, e o plano grátis tem pouco espaço
    FILES_QUOTA_MB: z.coerce.number().int().positive().max(100_000).default(350),
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
    path: ['GOOGLE_CLIENT_SECRET'],
    message: 'defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET juntos',
  })
  .refine((env) => !env.BREVO_API_KEY === !env.MAIL_FROM, {
    path: ['MAIL_FROM'],
    message: 'defina BREVO_API_KEY e MAIL_FROM juntos',
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Variável definida como "" (comum em docker compose e .env) conta como não definida
  const defined = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined && value !== ''));
  const parsed = envSchema.safeParse({ ...defined, APP_URL: defined.APP_URL ?? defined.RENDER_EXTERNAL_URL });
  if (!parsed.success) {
    throw new Error(`Configuração inválida: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
