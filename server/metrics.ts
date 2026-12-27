import type { Lead, PropertyRecord, VisitEvent } from './store.js';
import {
  dailySeries,
  inPeriod,
  periodStart,
  type DailyPoint,
  type MetricsPeriod,
} from './report.js';

/**
 * Agregação das métricas da Fase 4.
 *
 * Eventos são anônimos: guardam só um id de sessão aleatório gerado no
 * navegador (sem IP, sem cookie de rastreio). "Visita" é a abertura do tour
 * público; a mesma sessão reabrindo em até 30 minutos conta uma visita só
 * (deduplicação no endpoint), e visitantes únicos são sessões distintas.
 */

export interface RoomMetric {
  roomId: string;
  roomName: string;
  views: number;
}

export interface SourceMetric {
  source: string;
  visits: number;
}

export interface PropertyMetrics {
  propertyId: string;
  name: string;
  slug: string;
  status: PropertyRecord['status'];
  /** Aberturas do tour público (sessão deduplicada em 30 min). */
  visits: number;
  /** Sessões distintas que abriram o tour. */
  uniqueVisitors: number;
  /** Entradas em cômodos dentro do tour. */
  roomViews: number;
  /** Cômodos mais visitados, do maior para o menor. */
  topRooms: RoomMetric[];
  whatsappClicks: number;
  leads: number;
  /** Leads ÷ visitas, em % com uma casa decimal (0 sem visitas). */
  conversionRate: number;
  /** Tempo médio de permanência em segundos (null sem medição). */
  avgDurationSeconds: number | null;
  sources: SourceMetric[];
  lastVisitAt: string | null;
}

export interface MetricsSummary {
  /** Janela do relatório: 7d, 30d, 90d ou o histórico todo. */
  period: MetricsPeriod;
  /** Início da janela em ISO (null no histórico todo). */
  since: string | null;
  /** Visitas e leads por dia dentro da janela. */
  daily: DailyPoint[];
  totals: {
    visits: number;
    uniqueVisitors: number;
    roomViews: number;
    whatsappClicks: number;
    leads: number;
    conversionRate: number;
    avgDurationSeconds: number | null;
  };
  properties: PropertyMetrics[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function summarizeProperty(
  property: PropertyRecord,
  events: VisitEvent[],
  leads: Lead[],
): PropertyMetrics {
  const own = events.filter((e) => e.propertyId === property.id);
  const views = own.filter((e) => e.type === 'view');
  const roomEvents = own.filter((e) => e.type === 'room');
  const durations = own
    .filter((e) => e.type === 'duration' && e.durationSeconds !== null)
    .map((e) => e.durationSeconds as number);
  const ownLeads = leads.filter((l) => l.propertyId === property.id);

  const rooms = new Map<string, RoomMetric>();
  for (const e of roomEvents) {
    if (!e.roomId) continue;
    const current = rooms.get(e.roomId) ?? {
      roomId: e.roomId,
      roomName: e.roomName ?? e.roomId,
      views: 0,
    };
    current.views += 1;
    if (e.roomName) current.roomName = e.roomName;
    rooms.set(e.roomId, current);
  }

  const sources = new Map<string, number>();
  for (const e of views) {
    const source = e.source || 'direto';
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }

  return {
    propertyId: property.id,
    name: property.name,
    slug: property.slug,
    status: property.status,
    visits: views.length,
    uniqueVisitors: new Set(views.map((e) => e.sessionId)).size,
    roomViews: roomEvents.length,
    topRooms: [...rooms.values()].sort((a, b) => b.views - a.views).slice(0, 5),
    whatsappClicks: own.filter((e) => e.type === 'whatsapp_click').length,
    leads: ownLeads.length,
    conversionRate: views.length ? round1((ownLeads.length / views.length) * 100) : 0,
    avgDurationSeconds: durations.length
      ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
      : null,
    sources: [...sources.entries()]
      .map(([source, visits]) => ({ source, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 5),
    lastVisitAt: views.length
      ? views.map((e) => e.createdAt).sort().at(-1) ?? null
      : null,
  };
}

export function summarizeMetrics(
  properties: PropertyRecord[],
  allEvents: VisitEvent[],
  allLeads: Lead[],
  options: { period?: MetricsPeriod; now?: Date } = {},
): MetricsSummary {
  const period = options.period ?? 'all';
  const now = options.now ?? new Date();
  const start = periodStart(period, now);
  const events = allEvents.filter((e) => inPeriod(e.createdAt, start));
  const leads = allLeads.filter((l) => inPeriod(l.createdAt, start));
  const perProperty = properties
    .map((p) => summarizeProperty(p, events, leads))
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));

  const views = events.filter((e) => e.type === 'view');
  const durations = events
    .filter((e) => e.type === 'duration' && e.durationSeconds !== null)
    .map((e) => e.durationSeconds as number);

  return {
    period,
    since: start ? start.toISOString() : null,
    daily: dailySeries(events, leads, period, now),
    totals: {
      visits: views.length,
      uniqueVisitors: new Set(views.map((e) => e.sessionId)).size,
      roomViews: events.filter((e) => e.type === 'room').length,
      whatsappClicks: events.filter((e) => e.type === 'whatsapp_click').length,
      leads: leads.length,
      conversionRate: views.length ? round1((leads.length / views.length) * 100) : 0,
      avgDurationSeconds: durations.length
        ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
        : null,
    },
    properties: perProperty,
  };
}
