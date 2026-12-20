import type { DayCount } from "@/server/admin/dashboard";
import { Card, fmtNum } from "./ui";

/** One daily series as small bars: total for the period, peak day, and every value in the accessible label. */
export function TrendCard({ title, data }: { title: string; data: DayCount[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <Card title={`${title}, last ${data.length} days`}>
      <p className="text-2xl font-bold tabular-nums text-text">{fmtNum(total)}</p>
      <p className="text-xs text-text-muted">Busiest day: {fmtNum(total ? max : 0)}</p>
      <div className="mt-3 flex h-24 items-end gap-0.5 border-b border-border" role="img" aria-label={`${title} per day: ${data.map((d) => `${d.day} ${d.count}`).join(", ")}`}>
        {data.map((d) => (
          <div key={d.day} title={`${d.day}: ${d.count}`} className="flex h-full flex-1 items-end">
            <div className="w-full rounded-t bg-primary" style={{ height: d.count ? `${Math.max(6, (d.count / max) * 100)}%` : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-text-muted"><span>{data[0]?.day.slice(5)}</span><span>{data.at(-1)?.day.slice(5)}</span></div>
    </Card>
  );
}
