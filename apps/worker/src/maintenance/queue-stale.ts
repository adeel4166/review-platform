/** QA C4: staff get an alert when work has been waiting in a moderation queue for a day or more (posts waited 10 days unnoticed). */
export interface QueueAge { key: string; label: string; count: number; oldestHours: number | null }
export const STALE_AFTER_HOURS = 24;

/** Queues whose oldest waiting item is at least `hours` old. */
export const staleQueues = (queues: readonly QueueAge[], hours = STALE_AFTER_HOURS): QueueAge[] =>
  queues.filter((q) => q.count > 0 && q.oldestHours !== null && q.oldestHours >= hours);

const age = (h: number) => (h >= 48 ? `${Math.floor(h / 24)}d` : `${Math.floor(h)}h`);

/** One line per alert mail: counts and ages only, never content. */
export const staleSummary = (stale: readonly QueueAge[]): string =>
  stale.map((q) => `${q.label}: ${q.count} waiting, oldest ${age(q.oldestHours ?? 0)}`).join("; ").slice(0, 500);

/** The daily check runs once, at this UTC hour. */
export const isStaleCheckTime = (now: Date): boolean => now.getUTCHours() === 9 && now.getUTCMinutes() === 0;
