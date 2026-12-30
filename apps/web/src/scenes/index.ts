import { normalizeName } from '@almox/shared';
import { type ComponentType, createElement } from 'react';

import { CircuitScene } from './CircuitScene';
import { CombatScene } from './CombatScene';
import { HockeyScene } from './HockeyScene';
import { LineScene } from './LineScene';
import { PlanScene } from './PlanScene';
import { SumoScene } from './SumoScene';

export type Scene = ComponentType<{ className?: string }>;

/** As cenas da tela de entrada, na ordem em que aparecem */
export const ARENAS: { name: string; Scene: Scene }[] = [
  { name: 'Seguidor de linha', Scene: LineScene },
  { name: 'Sumô', Scene: SumoScene },
  { name: 'Combate', Scene: CombatScene },
  { name: 'Hockey', Scene: HockeyScene },
  { name: 'Eletrônica', Scene: CircuitScene },
];

const BY_WORD: [RegExp, Scene][] = [
  [/sumo/, SumoScene],
  [/co[mn]bate|arma|batalha|guerra/, CombatScene],
  [/ho(c|ck|ckey|quei)/, HockeyScene],
  [/linha|seguidor|corrida|pista/, LineScene],
  [/gest|admin|projeto|marketing|financ/, PlanScene],
];

/** A cena de um estoque sai do nome dele, que os capitães escolhem; o que não reconhece vira circuito. */
export function sceneFor(stockName: string): Scene {
  const name = normalizeName(stockName);
  return BY_WORD.find(([word]) => word.test(name))?.[1] ?? CircuitScene;
}

export const StockScene = ({ stock, className }: { stock: string; className?: string }) =>
  createElement(sceneFor(stock), { className });
