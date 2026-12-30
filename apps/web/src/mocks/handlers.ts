// API simulada no navegador (MSW) para a demonstração no GitHub Pages e para os testes.
// Segue as mesmas regras da API real; os dados ficam na memória e voltam ao inicial ao recarregar.
import {
  componentSchema,
  can,
  type ComponentItem,
  demoRobotStl,
  DEFAULT_PERMISSIONS,
  DEFAULT_STOCKS,
  fileNameSchema,
  importSchema,
  isStl,
  type Loan,
  loanSchema,
  loginSchema,
  matchesSearch,
  type Member,
  memberUpdateSchema,
  newMemberSchema,
  type Permission,
  permissionsSchema,
  planImport,
  type Project,
  type ProjectFile,
  type ProjectItem,
  projectItemSchema,
  projectItemUpdateSchema,
  projectSchema,
  renewSchema,
  returnSchema,
  type Role,
  stockSchema,
  type User,
  withShortages,
} from '@almox/shared';
import { http, HttpResponse } from 'msw';
import { ZodError } from 'zod';

const DAY = 86_400_000;
const PASSWORD = 'robotica123';
const SESSION_KEY = 'almox-demo-session';

type StoredComponent = Omit<ComponentItem, 'onLoan' | 'available' | 'lowStock' | 'stockName' | 'photoId'>;
interface StoredLoan {
  id: number;
  componentId: number;
  userId: number;
  quantity: number;
  purpose: string;
  borrowedAt: number;
  dueAt: number;
  returnedAt: number | null;
  renewals?: number;
}

let users: (User & { password: string; blocked?: boolean; stockIds?: number[] })[] = [];
let stocks: { id: number; name: string }[] = [];
let components: StoredComponent[] = [];
let photos: { id: number; componentId: number; data: ArrayBuffer }[] = [];
let loans: StoredLoan[] = [];
type StoredProject = Pick<Project, 'id' | 'name' | 'description' | 'weightLimitG' | 'createdBy' | 'createdAt'>;
interface StoredItem {
  id: number;
  projectId: number;
  componentId: number | null;
  name: string | null;
  weightG: number | null;
  quantity: number;
}
type StoredFile = ProjectFile & { projectId: number; kind: 'image' | 'file'; data: ArrayBuffer };
let projects: StoredProject[] = [];
let projectItems: StoredItem[] = [];
let projectFiles: StoredFile[] = [];
let newAccountPermissions: Permission[] = [];
let nextId = 100;

export function resetMockData() {
  const now = Date.now();
  photos = [];
  newAccountPermissions = [...DEFAULT_PERMISSIONS];
  users = [
    { id: 1, name: 'Capitã Demo', email: 'capitao@almox.dev', role: 'captain', password: PASSWORD, permissions: [] },
    { id: 2, name: 'Ana Souza', email: 'ana@almox.dev', role: 'member', password: PASSWORD, permissions: [...DEFAULT_PERMISSIONS], stockIds: [1, 2] },
    { id: 3, name: 'Bruno Lima', email: 'bruno@almox.dev', role: 'member', password: PASSWORD, permissions: [...DEFAULT_PERMISSIONS], stockIds: [5] },
  ];
  stocks = DEFAULT_STOCKS.map((name, index) => ({ id: index + 1, name }));
  components = [
    { id: 1, name: 'Sensor de refletância QTR-8A', sku: 'SEN-QTR8A', stockId: 2, category: 'sensor', quantity: 6, minQuantity: 2, location: 'Gaveta A1', weightG: 3.1, price: 89.9, dimensions: '75 x 13 x 3 mm' },
    { id: 2, name: 'Sensor ultrassônico HC-SR04', sku: 'SEN-HCSR04', stockId: 1, category: 'sensor', quantity: 10, minQuantity: 4, location: 'Gaveta A1', weightG: 8.5, price: 14.9, dimensions: '45 x 20 x 15 mm' },
    { id: 3, name: 'Motor N20 1000 rpm', sku: 'MOT-N20-1K', stockId: 2, category: 'motor', quantity: 12, minQuantity: 4, location: 'Gaveta B2', weightG: 10, price: 39.9, dimensions: '26 x 12 x 10 mm' },
    { id: 4, name: 'Ponte H TB6612FNG', sku: 'DRV-TB6612', stockId: 1, category: 'eletronica', quantity: 5, minQuantity: 2, location: 'Gaveta C1', weightG: 2.5, price: 24.9, dimensions: '20 x 20 mm' },
    { id: 5, name: 'ESP32 DevKit V1', sku: 'MCU-ESP32', stockId: 1, category: 'controlador', quantity: 4, minQuantity: 2, location: 'Armário 1', weightG: 9.8, price: 44.9, dimensions: '52 x 28 x 13 mm' },
    { id: 6, name: 'Arduino Nano', sku: 'MCU-NANO', stockId: 1, category: 'controlador', quantity: 6, minQuantity: 2, location: 'Armário 1', weightG: 7, price: 29.9, dimensions: '45 x 18 mm' },
    { id: 7, name: 'Bateria LiPo 2S 850 mAh', sku: 'BAT-2S-850', stockId: 5, category: 'bateria', quantity: 4, minQuantity: 3, location: 'Caixa antichamas', weightG: 48, price: 79.9, dimensions: '56 x 30 x 16 mm' },
    { id: 8, name: 'Roda de silicone 34 mm', sku: 'MEC-RODA34', stockId: 5, category: 'mecanica', quantity: 16, minQuantity: 4, location: 'Gaveta D3', weightG: 12.5, price: 18, dimensions: '34 x 19 mm' },
    { id: 9, name: 'Ferro de solda 60 W', sku: 'FER-SOLDA60', stockId: 1, category: 'ferramenta', quantity: 3, minQuantity: 1, location: 'Bancada', weightG: null, price: null, dimensions: null },
  ];
  loans = [
    { id: 1, componentId: 5, userId: 2, quantity: 2, purpose: 'Seguidor de linha novo', borrowedAt: now - 3 * DAY, dueAt: now + 4 * DAY, returnedAt: null },
    { id: 2, componentId: 7, userId: 3, quantity: 2, purpose: 'Testes do sumô 500 g', borrowedAt: now - 10 * DAY, dueAt: now - 2 * DAY, returnedAt: null },
    { id: 3, componentId: 1, userId: 1, quantity: 1, purpose: 'Calibração da barra de sensores', borrowedAt: now - DAY, dueAt: now + 6 * DAY, returnedAt: null },
    { id: 4, componentId: 3, userId: 3, quantity: 2, purpose: 'Troca de motores', borrowedAt: now - 20 * DAY, dueAt: now - 13 * DAY, returnedAt: now - 14 * DAY },
  ];
  const createdAt = new Date(now - 30 * DAY).toISOString();
  projects = [
    { id: 1, name: 'Trovão', description: 'Sumô de 500 g, tração nas quatro rodas.', weightLimitG: 500, createdBy: 'Capitã Demo', createdAt },
    { id: 2, name: 'Risca-faca', description: 'Seguidor de linha com turbina.', weightLimitG: null, createdBy: 'Ana Souza', createdAt },
    { id: 3, name: 'Trovão 2', description: 'Reserva do Trovão para a próxima temporada.', weightLimitG: 500, createdBy: 'Capitã Demo', createdAt },
  ];
  const uses: [project: number, component: number, quantity: number][] = [
    ...([[1, 7, 2], [1, 8, 4], [1, 3, 4], [1, 4, 2], [1, 5, 1]] as [number, number, number][]),
    ...([[2, 1, 1], [2, 3, 2], [2, 6, 1], [3, 7, 3], [3, 3, 4], [3, 5, 1]] as [number, number, number][]),
  ];
  projectItems = [
    ...uses.map(([projectId, componentId, quantity], i) => ({ id: i + 1, projectId, componentId, name: null, weightG: null, quantity })),
    { id: 20, projectId: 1, componentId: null, name: 'Plástico da impressão', weightG: 145, quantity: 1 },
    { id: 21, projectId: 1, componentId: null, name: 'Parafusos e fios', weightG: 32, quantity: 1 },
    { id: 22, projectId: 2, componentId: null, name: 'Chassi de fibra', weightG: 28, quantity: 1 },
  ];
  const model = demoRobotStl().buffer;
  projectFiles = [
    { id: 1, projectId: 1, kind: 'file', name: 'trovao-montagem.stl', size: model.byteLength, uploadedBy: 'Capitã Demo', createdAt, data: model },
  ];
}
resetMockData();

// ---------- regras (as mesmas da API real) ----------

const onLoan = (componentId: number) =>
  loans.filter((l) => l.componentId === componentId && l.returnedAt === null).reduce((s, l) => s + l.quantity, 0);

function toComponent(c: StoredComponent): ComponentItem {
  const out = onLoan(c.id);
  const available = c.quantity - out;
  const photoId = photos.find((p) => p.componentId === c.id)?.id ?? null;
  return { ...c, photoId, stockName: stocks.find((s) => s.id === c.stockId)!.name, onLoan: out, available, lowStock: available <= c.minQuantity };
}

function toLoan(l: StoredLoan): Loan {
  const c = components.find((x) => x.id === l.componentId)!;
  const u = users.find((x) => x.id === l.userId) ?? { id: l.userId, name: 'Conta apagada' };
  return {
    id: l.id,
    component: { id: c.id, name: c.name, sku: c.sku, stockName: stocks.find((s) => s.id === c.stockId)!.name },
    user: { id: u.id, name: u.name },
    quantity: l.quantity,
    purpose: l.purpose,
    borrowedAt: new Date(l.borrowedAt).toISOString(),
    dueAt: new Date(l.dueAt).toISOString(),
    returnedAt: l.returnedAt ? new Date(l.returnedAt).toISOString() : null,
    renewals: l.renewals ?? 0,
    overdue: l.returnedAt === null && l.dueAt < Date.now(),
  };
}

function listProjects(): Project[] {
  const items = withShortages(
    projectItems.map(({ name, ...item }) => {
      const component = components.find((c) => c.id === item.componentId);
      return {
        ...item,
        name: component?.name ?? name!,
        stockName: component ? stocks.find((s) => s.id === component.stockId)!.name : null,
        category: component?.category ?? null,
        weightG: component ? component.weightG : item.weightG,
        price: component?.price ?? null,
        inStock: component?.quantity ?? null,
      };
    }),
  );
  return [...projects].reverse().map((project) => {
    const own = projectFiles.filter((file) => file.projectId === project.id);
    return {
      ...project,
      imageId: own.find((file) => file.kind === 'image')?.id ?? null,
      items: items.get(project.id) ?? ([] as ProjectItem[]),
      files: own
        .filter((file) => file.kind === 'file')
        .reverse()
        .map(({ id, name, size, uploadedBy, createdAt }) => ({ id, name, size, uploadedBy, createdAt })),
    };
  });
}
const projectResponse = (id: number, status = 200) => {
  const project = listProjects().find((p) => p.id === id);
  return project ? HttpResponse.json(project, { status }) : error(404, 'Projeto não encontrado.');
};

const error = (status: number, message: string) => HttpResponse.json({ error: message }, { status });

function validationError(e: ZodError) {
  const details: Record<string, string[]> = {};
  for (const issue of e.issues) (details[issue.path.join('.') || '_'] ??= []).push(issue.message);
  return HttpResponse.json({ error: 'Dados inválidos.', details }, { status: 400 });
}

/** Token falso "demo.<id>.<role>" — o suficiente para simular a autenticação */
function currentUser(request: Request): { id: number; role: Role; permissions: Permission[] } | null {
  const token = request.headers.get('Authorization')?.replace('Bearer ', '');
  const user = users.find((u) => String(u.id) === token?.split('.')[1]);
  return user && !user.blocked ? { id: user.id, role: user.role, permissions: user.permissions } : null;
}

const toStock = (s: { id: number; name: string }) => ({
  ...s,
  components: components.filter((c) => c.stockId === s.id).length,
});

const toMember = (u: (typeof users)[number]): Member => ({
  ...publicUser(u),
  blocked: u.blocked ?? false,
  owner: u.id === 1,
  openLoans: loans.filter((l) => l.userId === u.id && l.returnedAt === null).length,
  stocks: stocks.filter((s) => u.stockIds?.includes(s.id)).sort((a, b) => a.name.localeCompare(b.name)),
});

/** Mesmas verificações das rotas de capitão: devolve o erro, ou null se pode seguir */
function denyUnlessCaptain(request: Request) {
  const user = currentUser(request);
  if (!user) return error(401, 'Sessão expirada.');
  return user.role === 'captain' ? null : error(403, 'Você não tem permissão para isso.');
}

function denyUnless(request: Request, permission: Permission) {
  const user = currentUser(request);
  if (!user) return error(401, 'Sessão expirada.');
  return can(user, permission) ? null : error(403, 'Você não tem permissão para isso.');
}

/** Estoques que a pessoa pode ver (as mesmas regras da API) */
function visibleStocks(request: Request) {
  const user = currentUser(request);
  if (can(user, 'viewAllStocks') || can(user, 'manageStocks')) return stocks;
  return stocks.filter((s) => users.find((u) => u.id === user?.id)?.stockIds?.includes(s.id));
}
const isVisible = (request: Request, stockId: number) => visibleStocks(request).some((s) => s.id === stockId);

function session(user: User) {
  sessionStorage.setItem(SESSION_KEY, String(user.id));
  return { accessToken: `demo.${user.id}.${user.role}`, user: publicUser(user) };
}

const publicUser = ({ id, name, email, role, permissions }: User): User => ({ id, name, email, role, permissions });

async function body(request: Request): Promise<unknown> {
  return request.json().catch(() => ({}));
}

/** Ver os projetos: quem edita também vê */
function denyProjects(request: Request) {
  return can(currentUser(request), 'editProjects') ? null : denyUnless(request, 'viewProjects');
}

const sameProject = (name: string, exceptId?: number) =>
  projects.some((p) => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase());

const sameStock = (name: string, exceptId?: number) =>
  stocks.some((s) => s.id !== exceptId && s.name.toLowerCase() === name.toLowerCase());

export const handlers = [
  // A demonstração não tem servidor para enviar e-mails nem falar com o Google: a tela esconde os dois
  http.get('*/api/auth/config', () => HttpResponse.json({ google: false, email: false })),

  http.post('*/api/auth/login', async ({ request }) => {
    const parsed = loginSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const user = users.find((u) => u.email === parsed.data.email && u.password === parsed.data.password);
    if (user?.blocked) return error(403, 'Esta conta está bloqueada. Fale com um capitão da equipe.');
    return user ? HttpResponse.json(session(user)) : error(401, 'E-mail ou senha incorretos.');
  }),

  http.post('*/api/auth/refresh', () => {
    const user = users.find((u) => String(u.id) === sessionStorage.getItem(SESSION_KEY));
    return user && !user.blocked
      ? HttpResponse.json(session(user))
      : error(401, 'Sessão expirada. Faça login novamente.');
  }),

  http.post('*/api/auth/logout', () => {
    sessionStorage.removeItem(SESSION_KEY);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('*/api/components', ({ request }) => {
    if (!currentUser(request)) return error(401, 'Sessão expirada.');
    const url = new URL(request.url);
    const search = url.searchParams.get('search') ?? '';
    const category = url.searchParams.get('category');
    const stockId = Number(url.searchParams.get('stockId'));
    return HttpResponse.json(
      components
        .filter((c) => isVisible(request, c.stockId))
        .filter((c) => !search || matchesSearch(search, c.name, c.sku, c.location))
        .filter((c) => !category || c.category === category)
        .filter((c) => !stockId || c.stockId === stockId)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(toComponent),
    );
  }),

  http.post('*/api/components', async ({ request }) => {
    const denied = denyUnless(request, 'createComponents');
    if (denied) return denied;
    const parsed = componentSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (!isVisible(request, parsed.data.stockId)) return error(404, 'Estoque não encontrado.');
    if (components.some((c) => c.sku === parsed.data.sku && c.stockId === parsed.data.stockId)) return error(409, 'Já existe um registro com esses dados.');
    const created = { weightG: null, price: null, dimensions: null, ...parsed.data, id: nextId++ };
    components.push(created);
    return HttpResponse.json(toComponent(created), { status: 201 });
  }),

  http.post('*/api/components/import', async ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const allowed = {
      create: can(user, 'createComponents'),
      edit: can(user, 'editComponents'),
      manageStocks: can(user, 'manageStocks'),
    };
    if (!allowed.create && !allowed.edit) return error(403, 'Você não tem permissão para isso.');
    const parsed = importSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const visible = visibleStocks(request);
    const { changes, ...result } = planImport(parsed.data.rows, {
      stocks: visible,
      hiddenStocks: stocks.filter((s) => !visible.includes(s)).map((s) => s.name),
      components: components.filter((c) => isVisible(request, c.stockId)).map(toComponent),
      allowed,
    });
    if (parsed.data.dryRun) return HttpResponse.json(result);
    if (result.rows.some((row) => row.action === 'error')) {
      return error(422, 'Nada foi importado: há linhas com problema.');
    }
    for (const name of result.newStocks) stocks.push({ id: nextId++, name });
    for (const { id, stock, ...data } of changes) {
      const saved = { ...data, id: id ?? nextId++, stockId: stocks.find((s) => s.name === stock)!.id };
      components = [...components.filter((c) => c.id !== saved.id), saved];
    }
    return HttpResponse.json(result);
  }),

  http.put('*/api/components/:id', async ({ request, params }) => {
    const denied = denyUnless(request, 'editComponents');
    if (denied) return denied;
    const parsed = componentSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const index = components.findIndex((c) => c.id === Number(params.id));
    if (index < 0 || !isVisible(request, components[index]!.stockId)) return error(404, 'Componente não encontrado.');
    if (!isVisible(request, parsed.data.stockId)) return error(404, 'Estoque não encontrado.');
    const out = onLoan(Number(params.id));
    if (parsed.data.quantity < out) {
      return error(422, `Há ${out} unidade(s) emprestada(s); a quantidade não pode ficar abaixo disso.`);
    }
    components[index] = { ...components[index]!, ...parsed.data };
    return HttpResponse.json(toComponent(components[index]!));
  }),

  http.put('*/api/components/:id/photo', async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const component = components.find((c) => c.id === Number(params.id));
    if (!component || !isVisible(request, component.stockId)) return error(404, 'Componente não encontrado.');
    const hasPhoto = photos.some((p) => p.componentId === component.id);
    if (!can(user, 'editComponents') && !(can(user, 'createComponents') && !hasPhoto)) {
      return error(403, 'Você não tem permissão para isso.');
    }
    const data = await request.arrayBuffer();
    photos = [...photos.filter((p) => p.componentId !== component.id), { id: nextId++, componentId: component.id, data }];
    return HttpResponse.json(toComponent(component));
  }),

  http.delete('*/api/components/:id/photo', ({ request, params }) => {
    const denied = denyUnless(request, 'editComponents');
    if (denied) return denied;
    const component = components.find((c) => c.id === Number(params.id));
    if (!component || !isVisible(request, component.stockId)) return error(404, 'Componente não encontrado.');
    photos = photos.filter((p) => p.componentId !== component.id);
    return HttpResponse.json(toComponent(component));
  }),

  http.get('*/api/components/:id/photo/:photoId', ({ request, params }) => {
    if (!currentUser(request)) return error(401, 'Sessão expirada.');
    const photo = photos.find((p) => p.id === Number(params.photoId));
    return photo ? HttpResponse.arrayBuffer(photo.data) : error(404, 'Foto não encontrada.');
  }),

  http.get('*/api/loans', ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const status = new URL(request.url).searchParams.get('status');
    const now = Date.now();
    return HttpResponse.json(
      loans
        .filter((l) => can(user, 'viewAllLoans') || l.userId === user.id)
        .filter((l) =>
          status === 'open'
            ? l.returnedAt === null
            : status === 'returned'
              ? l.returnedAt !== null
              : status === 'overdue'
                ? l.returnedAt === null && l.dueAt < now
                : true,
        )
        .sort((a, b) => b.borrowedAt - a.borrowedAt)
        .map(toLoan),
    );
  }),

  http.post('*/api/loans', async ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    if (!can(user, 'borrow')) return error(403, 'Você não tem permissão para isso.');
    const parsed = loanSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const component = components.find((c) => c.id === parsed.data.componentId);
    if (!component || !isVisible(request, component.stockId)) return error(404, 'Componente não encontrado.');
    const available = component.quantity - onLoan(component.id);
    if (parsed.data.quantity > available) {
      return error(422, `Só há ${available} unidade(s) de ${component.name} disponível(is).`);
    }
    const loan: StoredLoan = {
      id: nextId++,
      componentId: component.id,
      userId: user.id,
      quantity: parsed.data.quantity,
      purpose: parsed.data.purpose,
      borrowedAt: Date.now(),
      dueAt: Date.now() + parsed.data.days * DAY,
      returnedAt: null,
    };
    loans.push(loan);
    return HttpResponse.json(toLoan(loan), { status: 201 });
  }),

  http.post('*/api/loans/:id/return', async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const loan = loans.find((l) => l.id === Number(params.id));
    if (!loan) return error(404, 'Empréstimo não encontrado.');
    if (!can(user, 'returnAnyLoan') && loan.userId !== user.id) return error(403, 'Você não tem permissão para isso.');
    if (loan.returnedAt !== null) return error(422, 'Este empréstimo já foi devolvido.');
    const parsed = returnSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const returning = parsed.data.quantity ?? loan.quantity;
    if (returning > loan.quantity) return error(422, `Só falta devolver ${loan.quantity} unidade(s) deste empréstimo.`);
    if (returning === loan.quantity) {
      loan.returnedAt = Date.now();
      return HttpResponse.json(toLoan(loan));
    }
    loan.quantity -= returning;
    const returned = { ...loan, id: nextId++, quantity: returning, returnedAt: Date.now() };
    loans.push(returned);
    return HttpResponse.json(toLoan(returned));
  }),

  http.post('*/api/loans/:id/renew', async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const loan = loans.find((l) => l.id === Number(params.id));
    if (!can(user, 'borrow') || (loan && user.role !== 'captain' && loan.userId !== user.id)) {
      return error(403, 'Você não tem permissão para isso.');
    }
    const parsed = renewSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (!loan) return error(404, 'Empréstimo não encontrado.');
    if (loan.returnedAt !== null) return error(422, 'Este empréstimo já foi devolvido.');
    if (!isVisible(request, components.find((c) => c.id === loan.componentId)!.stockId)) {
      return error(422, 'Você não tem mais acesso ao estoque desta peça. Fale com um capitão.');
    }
    const dueAt = Date.now() + parsed.data.days * DAY;
    if (dueAt <= loan.dueAt) return error(422, 'O prazo atual já vai além disso. Escolha mais dias.');
    Object.assign(loan, { dueAt, renewals: (loan.renewals ?? 0) + 1 });
    return HttpResponse.json(toLoan(loan));
  }),

  http.get('*/api/dashboard', ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    const all = components.filter((c) => isVisible(request, c.stockId)).map(toComponent);
    const open = loans.filter((l) => l.returnedAt === null).map(toLoan);
    return HttpResponse.json({
      components: all.length,
      itemsInStock: all.reduce((sum, c) => sum + c.available, 0),
      lowStock: all.filter((c) => c.lowStock),
      openLoans: open.length,
      overdueLoans: can(user, 'viewAllLoans') ? open.filter((l) => l.overdue) : [],
      myLoans: open.filter((l) => l.user.id === user.id),
    });
  }),

  http.get('*/api/members', ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    if (user.role !== 'captain') return error(403, 'Você não tem permissão para isso.');
    return HttpResponse.json(users.map(toMember).sort((a, b) => a.name.localeCompare(b.name)));
  }),

  http.post('*/api/members', async ({ request }) => {
    const user = currentUser(request);
    if (!user) return error(401, 'Sessão expirada.');
    if (user.role !== 'captain') return error(403, 'Você não tem permissão para isso.');
    const parsed = newMemberSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (users.some((u) => u.email === parsed.data.email)) return error(409, 'Já existe um registro com esses dados.');
    const created = { id: nextId++, ...parsed.data, permissions: newAccountPermissions };
    users.push(created);
    return HttpResponse.json(toMember(created), { status: 201 });
  }),

  http.get('*/api/members/default-permissions', ({ request }) =>
    denyUnlessCaptain(request) ?? HttpResponse.json({ permissions: newAccountPermissions }),
  ),

  http.put('*/api/members/default-permissions', async ({ request }) => {
    const denied = denyUnlessCaptain(request);
    if (denied) return denied;
    const { permissions } = (await body(request)) as { permissions: unknown };
    const parsed = permissionsSchema.safeParse(permissions);
    if (!parsed.success) return validationError(parsed.error);
    newAccountPermissions = parsed.data;
    return HttpResponse.json({ permissions: newAccountPermissions });
  }),

  http.patch('*/api/members/:id', async ({ request, params }) => {
    const denied = denyUnlessCaptain(request);
    if (denied) return denied;
    const parsed = memberUpdateSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const target = users.find((u) => u.id === Number(params.id));
    if (!target) return error(404, 'Membro não encontrado.');
    const { stockIds, ...access } = parsed.data;
    if (stockIds) target.stockIds = stockIds;
    if (Object.keys(access).length === 0) return HttpResponse.json(toMember(target));
    if (target.id === 1) return error(422, 'A conta do capitão principal não pode ser alterada.');
    if (target.id === currentUser(request)!.id) return error(422, 'Você não pode alterar a sua própria conta por aqui.');
    Object.assign(target, access);
    return HttpResponse.json(toMember(target));
  }),

  http.delete('*/api/members/:id', ({ request, params }) => {
    const denied = denyUnlessCaptain(request);
    if (denied) return denied;
    const target = users.find((u) => u.id === Number(params.id));
    if (!target) return error(404, 'Membro não encontrado.');
    if (target.id === 1) return error(422, 'A conta do capitão principal não pode ser alterada.');
    if (target.id === currentUser(request)!.id) return error(422, 'Você não pode alterar a sua própria conta por aqui.');
    const { openLoans } = toMember(target);
    if (openLoans > 0) {
      return error(422, `${target.name} ainda tem ${openLoans} empréstimo(s) em aberto. Registre a devolução antes de apagar.`);
    }
    users = users.filter((u) => u !== target);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('*/api/stocks', ({ request }) => {
    if (!currentUser(request)) return error(401, 'Sessão expirada.');
    return HttpResponse.json(visibleStocks(request).map(toStock).sort((a, b) => a.name.localeCompare(b.name)));
  }),

  http.post('*/api/stocks', async ({ request }) => {
    const denied = denyUnless(request, 'manageStocks');
    if (denied) return denied;
    const parsed = stockSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (sameStock(parsed.data.name)) return error(409, 'Já existe um registro com esses dados.');
    const created = { id: nextId++, name: parsed.data.name };
    stocks.push(created);
    return HttpResponse.json(toStock(created), { status: 201 });
  }),

  http.put('*/api/stocks/:id', async ({ request, params }) => {
    const denied = denyUnless(request, 'manageStocks');
    if (denied) return denied;
    const parsed = stockSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const stock = stocks.find((s) => s.id === Number(params.id));
    if (!stock) return error(404, 'Estoque não encontrado.');
    if (sameStock(parsed.data.name, stock.id)) return error(409, 'Já existe um registro com esses dados.');
    stock.name = parsed.data.name;
    return HttpResponse.json(toStock(stock));
  }),

  http.delete('*/api/stocks/:id', ({ request, params }) => {
    const denied = denyUnless(request, 'manageStocks');
    if (denied) return denied;
    const stock = stocks.find((s) => s.id === Number(params.id));
    if (!stock) return error(404, 'Estoque não encontrado.');
    const count = toStock(stock).components;
    if (count > 0) {
      return error(422, `Este estoque ainda tem ${count} componente(s). Mude-os de estoque antes de excluir.`);
    }
    stocks = stocks.filter((s) => s !== stock);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('*/api/projects', ({ request }) => denyProjects(request) ?? HttpResponse.json(listProjects())),

  http.get('*/api/projects/storage', ({ request }) =>
    denyProjects(request) ??
    HttpResponse.json({ usedBytes: projectFiles.reduce((sum, file) => sum + file.size, 0), limitBytes: 350 * 1024 * 1024 }),
  ),

  http.get('*/api/projects/:id', ({ request, params }) => denyProjects(request) ?? projectResponse(Number(params.id))),

  http.post('*/api/projects', async ({ request }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    const parsed = projectSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (sameProject(parsed.data.name)) return error(409, 'Já existe um registro com esses dados.');
    const id = nextId++;
    const createdBy = users.find((u) => u.id === currentUser(request)!.id)!.name;
    projects.push({ id, ...parsed.data, createdBy, createdAt: new Date().toISOString() });
    return projectResponse(id, 201);
  }),

  http.put('*/api/projects/:id', async ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    const id = Number(params.id);
    const parsed = projectSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    if (sameProject(parsed.data.name, id)) return error(409, 'Já existe um registro com esses dados.');
    projects = projects.map((project) => (project.id === id ? { ...project, ...parsed.data } : project));
    return projectResponse(id);
  }),

  http.delete('*/api/projects/:id', ({ request, params }) => {
    const denied = denyUnlessCaptain(request);
    if (denied) return denied;
    const id = Number(params.id);
    projects = projects.filter((project) => project.id !== id);
    projectItems = projectItems.filter((item) => item.projectId !== id);
    projectFiles = projectFiles.filter((file) => file.projectId !== id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('*/api/projects/:id/items', async ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    const projectId = Number(params.id);
    const parsed = projectItemSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    const item = { id: nextId++, projectId, componentId: null, name: null, weightG: null, ...parsed.data };
    if (item.componentId !== null) {
      const component = components.find((c) => c.id === item.componentId);
      if (!component || !isVisible(request, component.stockId)) return error(404, 'Componente não encontrado.');
      if (projectItems.some((i) => i.projectId === projectId && i.componentId === item.componentId)) {
        return error(409, `${component.name} já está no projeto. Mude a quantidade dela na lista.`);
      }
    }
    projectItems.push(item);
    return projectResponse(projectId, 201);
  }),

  http.put('*/api/projects/:id/items/:itemId', async ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    const parsed = projectItemUpdateSchema.safeParse(await body(request));
    if (!parsed.success) return validationError(parsed.error);
    projectItems = projectItems.map((item) => (item.id === Number(params.itemId) ? { ...item, ...parsed.data } : item));
    return projectResponse(Number(params.id));
  }),

  http.delete('*/api/projects/:id/items/:itemId', ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    projectItems = projectItems.filter((item) => item.id !== Number(params.itemId));
    return projectResponse(Number(params.id));
  }),

  http.post('*/api/projects/:id/files', async ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    const projectId = Number(params.id);
    const query = new URL(request.url).searchParams;
    const kind = query.get('kind') === 'image' ? 'image' : 'file';
    const name = fileNameSchema.safeParse(query.get('name'));
    if (kind === 'file' && !name.success) return validationError(name.error);
    const data = await request.arrayBuffer();
    if (data.byteLength === 0) return error(422, 'O arquivo está vazio.');
    if (kind === 'image') projectFiles = projectFiles.filter((file) => file.projectId !== projectId || file.kind !== 'image');
    projectFiles.push({
      id: nextId++,
      projectId,
      kind,
      name: name.data ?? 'foto.jpg',
      size: data.byteLength,
      uploadedBy: users.find((u) => u.id === currentUser(request)!.id)!.name,
      createdAt: new Date().toISOString(),
      data,
    });
    return projectResponse(projectId, 201);
  }),

  http.get('*/api/projects/:id/files/:fileId/:mode', ({ request, params }) => {
    const denied = denyProjects(request) ?? (params.mode === 'download' ? denyUnless(request, 'downloadFiles') : null);
    if (denied) return denied;
    const file = projectFiles.find((f) => f.id === Number(params.fileId));
    if (!file) return error(404, 'Arquivo não encontrado.');
    if (params.mode === 'view' && file.kind === 'file' && !isStl(file.name)) return error(403, 'Você não tem permissão para isso.');
    return HttpResponse.arrayBuffer(file.data);
  }),

  http.delete('*/api/projects/:id/files/:fileId', ({ request, params }) => {
    const denied = denyUnless(request, 'editProjects');
    if (denied) return denied;
    projectFiles = projectFiles.filter((file) => file.id !== Number(params.fileId));
    return projectResponse(Number(params.id));
  }),
];
