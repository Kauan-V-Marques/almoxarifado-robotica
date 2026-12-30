const DAY = 86_400_000;

/** Dias do calendário até a data: 0 é hoje, negativo já passou */
export function daysUntil(iso: string, now = new Date()): number {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Arredonda: com horário de verão, um dia pode ter 23 ou 25 horas
  return Math.round((midnight(new Date(iso)) - midnight(now)) / DAY);
}

export function deadlineText(days: number): string {
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  if (days === -1) return 'Venceu ontem';
  return days > 0 ? `Faltam ${days} dias` : `Venceu há ${-days} dias`;
}

export const dateIn = (days: number) => new Date(Date.now() + days * DAY).toISOString();

/** Quanto do prazo já passou, de 0 (acabou de pegar) a 1 (dia de devolver, ou depois) */
export function deadlineProgress({ borrowedAt, dueAt }: { borrowedAt: string; dueAt: string }): number {
  const start = Date.parse(borrowedAt);
  return Math.min(1, Math.max(0, (Date.now() - start) / (Date.parse(dueAt) - start)));
}
