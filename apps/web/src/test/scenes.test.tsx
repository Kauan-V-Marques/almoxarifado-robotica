import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { sceneFor } from '../scenes';
import { CircuitScene } from '../scenes/CircuitScene';
import { CombatScene } from '../scenes/CombatScene';
import { HockeyScene } from '../scenes/HockeyScene';
import { LineScene } from '../scenes/LineScene';
import { PlanScene } from '../scenes/PlanScene';
import { SumoScene } from '../scenes/SumoScene';
import { renderApp } from './render';

describe('cenas das categorias', () => {
  it.each([
    ['Sumô', SumoScene],
    ['Sumô Jr', SumoScene],
    ['Combate', CombatScene],
    ['conbate 3 kg', CombatScene],
    ['Hockey', HockeyScene],
    ['hock', HockeyScene],
    ['Seguidor de linha', LineScene],
    ['Gestão', PlanScene],
    ['Eletrônica', CircuitScene],
    ['Drone', CircuitScene],
  ])('%s', (name, scene) => expect(sceneFor(name)).toBe(scene));

  it('a tela de entrada deixa escolher a arena', async () => {
    const { user } = renderApp('/login');
    expect(await screen.findByRole('button', { name: 'Seguidor de linha' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Combate' }));
    expect(screen.getByRole('button', { name: 'Combate' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('o estoque aberto ganha a faixa com o resumo, e buscar esconde', async () => {
    const { user } = renderApp('/componentes?estoque=5', { as: 'ana' });
    const banner = await screen.findByRole('region', { name: 'Estoque Sumô' });
    expect(banner).toHaveTextContent('2 tipos de peça, 18 unidades disponíveis1 para repor');
    await user.type(screen.getByLabelText('Buscar por nome, código ou local'), 'roda');
    expect(screen.queryByRole('region', { name: 'Estoque Sumô' })).not.toBeInTheDocument();
  });
});
