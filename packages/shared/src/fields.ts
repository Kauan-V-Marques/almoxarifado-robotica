// Campos numéricos digitados como texto, usados em mais de um formulário.
import { z } from 'zod';

import { parseWeight } from './measures';

// Um input de texto manda "", e campo vazio é "não sei" (null), nunca zero
export const parsedNumber = (parse: (text: string) => number | null, example: string, max: number) =>
  z
    .union([z.string(), z.number(), z.null()])
    .transform((value, ctx) => {
      if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
      const parsed = parse(typeof value === 'number' ? value.toFixed(2).replace('.', ',') : value);
      if (parsed === null) ctx.addIssue({ code: 'custom', message: `Use um número, como ${example}` });
      return parsed;
    })
    .pipe(z.number().min(0, 'Não pode ser negativo').max(max, 'Valor alto demais').nullable());

export const weightSchema = parsedNumber(parseWeight, '25 ou 1,2 kg', 1_000_000);
