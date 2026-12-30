import type { Category } from './index';
import { normalizeName } from './normalize';

/**
 * Palavras que entregam a categoria pelo nome da peça. A ordem importa: "Driver de motor" é eletrônica
 * e "Sensor de temperatura do motor" é sensor.
 */
const WORDS: [Category, string[]][] = [
  ['ferramenta', ['ferro de solda', 'estacao de solda', 'sugador', 'alicate', 'chave de fenda', 'chave phillips', 'chave philips', 'chave allen', 'multimetro', 'paquimetro', 'furadeira', 'parafusadeira', 'estilete', 'tesoura', 'lima', 'serra', 'martelo', 'osciloscopio']],
  ['controlador', ['arduino', 'esp32', 'esp8266', 'raspberry', 'stm32', 'teensy', 'atmega328', 'microcontrolador', 'nodemcu', 'pico']],
  ['bateria', ['bateria', 'lipo', 'li-po', 'pilha', '18650']],
  ['eletronica', ['driver', 'ponte h', 'esc', 'l298n', 'tb6612', 'tb6612fng']],
  ['sensor', ['sensor', 'ultrassonico', 'hc-sr04', 'qtr', 'qtr-8a', 'giroscopio', 'acelerometro', 'mpu6050', 'encoder', 'camera', 'lidar', 'infravermelho']],
  ['motor', ['motor', 'servo', 'servomotor', 'micro servo', 'motorredutor', 'redutor', 'caixa de reducao', 'brushless', 'n20']],
  ['mecanica', ['roda', 'pneu', 'parafuso', 'porca', 'arruela', 'engrenagem', 'chassi', 'mancal', 'rolamento', 'eixo', 'polia', 'correia', 'lamina', 'espacador', 'suporte', 'aluminio', 'helice', 'acoplamento']],
  ['eletronica', ['resistor', 'capacitor', 'led', 'diodo', 'transistor', 'mosfet', 'regulador', 'conversor', 'modulo', 'placa', 'fio', 'cabo', 'jumper', 'conector', 'protoboard', 'buzzer', 'display', 'rele', 'potenciometro', 'botao', 'interruptor', 'bluetooth', 'carregador', 'fusivel', 'xt60', 'xt30']],
];

const patterns = WORDS.map(([category, words]) => ({
  category,
  // Palavra inteira, com plural: "led" não pode casar com "deLEDa"
  pattern: new RegExp(`(^|[^a-z0-9])(${words.join('|')})(s|es)?($|[^a-z0-9])`),
}));

/** Categoria provável pelo nome da peça, ou undefined quando não dá para saber. */
export function guessCategory(name: string): Category | undefined {
  const text = normalizeName(name);
  return patterns.find(({ pattern }) => pattern.test(text))?.category;
}
