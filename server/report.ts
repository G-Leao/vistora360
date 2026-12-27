import type { Lead, VisitEvent } from './store.js';

/**
 * Relatório por período e exportação de leads (Fase 5, parte 1).
 *
 * O período conta dias de calendário no fuso da imobiliária
 * (America/Sao_Paulo), incluindo hoje: "7d" é hoje e os 6 dias anteriores.
 * Assim o gráfico diário e os totais contam a mesma janela, e uma visita
 * às 22h não cai no dia seguinte como cairia em UTC.
 */

export type MetricsPeriod = '7d' | '30d' | '90d' | 'all';

export const METRICS_PERIODS: MetricsPeriod[] = ['7d', '30d', '90d', 'all'];

/** Sem parâmetro vale o histórico todo; valor desconhecido devolve null. */
export function parseMetricsPeriod(raw: unknown): MetricsPeriod | null {
  if (raw === undefined || raw === null || raw === '') return 'all';
  return METRICS_PERIODS.includes(raw as MetricsPeriod) ? (raw as MetricsPeriod) : null;
}

export function periodDays(period: MetricsPeriod): number | null {
  if (period === '7d') return 7;
  if (period === '30d') return 30;
  if (period === '90d') return 90;
  return null;
}

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Dia de calendário em São Paulo, no formato AAAA-MM-DD. */
export function dayKey(date: Date): string {
  return dayFormatter.format(date);
}

function shiftDayKey(key: string, deltaDays: number): string {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10);
}

/**
 * Início da janela do período (meia-noite em São Paulo do primeiro dia).
 * O Brasil não tem horário de verão desde 2019, então o deslocamento é
 * fixo em UTC-3. Período "all" não tem início.
 */
export function periodStart(period: MetricsPeriod, now: Date): Date | null {
  const days = periodDays(period);
  if (days === null) return null;
  const firstDay = shiftDayKey(dayKey(now), -(days - 1));
  const [year, month, day] = firstDay.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 3, 0, 0));
}

export function inPeriod(isoDate: string, start: Date | null): boolean {
  if (!start) return true;
  const time = Date.parse(isoDate);
  return Number.isFinite(time) && time >= start.getTime();
}

export interface DailyPoint {
  /** Dia em São Paulo, AAAA-MM-DD. */
  date: string;
  visits: number;
  leads: number;
}

/**
 * Série diária de visitas e leads, um ponto por dia da janela (dias sem
 * movimento entram zerados, para o gráfico não pular dias). No histórico
 * todo, a série vai do primeiro registro até hoje, limitada a 90 dias.
 */
export function dailySeries(
  events: VisitEvent[],
  leads: Lead[],
  period: MetricsPeriod,
  now: Date,
): DailyPoint[] {
  const today = dayKey(now);
  const days = periodDays(period);
  let firstDay: string;
  if (days !== null) {
    firstDay = shiftDayKey(today, -(days - 1));
  } else {
    const stamps = [
      ...events.filter((e) => e.type === 'view').map((e) => e.createdAt),
      ...leads.map((l) => l.createdAt),
    ]
      .map((iso) => Date.parse(iso))
      .filter(Number.isFinite);
    if (stamps.length === 0) return [];
    firstDay = dayKey(new Date(Math.min(...stamps)));
    const earliest = shiftDayKey(today, -89);
    if (firstDay < earliest) firstDay = earliest;
  }

  const points = new Map<string, DailyPoint>();
  for (let key = firstDay; key <= today; key = shiftDayKey(key, 1)) {
    points.set(key, { date: key, visits: 0, leads: 0 });
  }
  for (const event of events) {
    if (event.type !== 'view') continue;
    const point = points.get(dayKey(new Date(event.createdAt)));
    if (point) point.visits += 1;
  }
  for (const lead of leads) {
    const point = points.get(dayKey(new Date(lead.createdAt)));
    if (point) point.leads += 1;
  }
  return [...points.values()];
}

const STATUS_LABEL: Record<Lead['status'], string> = {
  new: 'Novo',
  contacted: 'Contatado',
  archived: 'Arquivado',
};

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function csvCell(value: string): string {
  // Texto que começa com =, +, - ou @ viraria fórmula ao abrir no Excel ou
  // no Google Planilhas. O apóstrofo na frente mantém o texto como texto.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Leads em CSV pronto para o Excel em português: separador ponto e vírgula,
 * BOM para os acentos abrirem certos e data no fuso de São Paulo.
 */
export function leadsToCsv(
  leads: Lead[],
  propertyNameById: Map<string, string>,
): string {
  const header = ['Data', 'Nome', 'Telefone', 'E-mail', 'Imóvel', 'Origem', 'Status', 'Mensagem'];
  const rows = leads.map((lead) => [
    dateTimeFormatter.format(new Date(lead.createdAt)),
    lead.name,
    lead.phone,
    lead.email ?? '',
    propertyNameById.get(lead.propertyId) ?? '',
    lead.source,
    STATUS_LABEL[lead.status],
    lead.message ?? '',
  ]);
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(';'));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
