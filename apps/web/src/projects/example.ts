import { demoRobotStl, type Project } from '@almox/shared';

import { post, upload } from '../api/client';

const ITEMS = [
  { name: 'Plástico da impressão', weightG: 145 },
  { name: 'Bateria 2S', weightG: 48, quantity: 2 },
  { name: 'Motor N20', weightG: 10, quantity: 4 },
  { name: 'Roda de silicone', weightG: 12.5, quantity: 4 },
  { name: 'Placa e ponte H', weightG: 24 },
  { name: 'Parafusos e fios', weightG: 32 },
];

/** Um projeto pronto, para ver a tela funcionando antes de cadastrar os de verdade. */
export async function createExample(): Promise<number> {
  const { id } = await post<Project>('/api/projects', {
    name: 'Robô de exemplo',
    description: 'Mini sumô inventado para mostrar como fica um projeto. Pode apagar quando quiser.',
    weightLimitG: 500,
  });
  for (const item of ITEMS) await post(`/api/projects/${id}/items`, item);
  const model = new Blob([demoRobotStl()]);
  const send = (file: Blob, name: string, kind: string) =>
    upload(`/api/projects/${id}/files?${new URLSearchParams({ name, kind })}`, file);
  await send(model, 'robo-de-exemplo.stl', 'file');
  // Sem WebGL não há foto, e o projeto continua servindo de exemplo
  const photo = await import('./stage').then(({ photoOfStl }) => photoOfStl(model)).catch(() => null);
  if (photo) await send(photo, 'foto.jpg', 'image');
  return id;
}
