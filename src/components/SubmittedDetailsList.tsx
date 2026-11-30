import type { SubmittedDetailsListProps } from "../types";

export function SubmittedDetailsList({ rows }: SubmittedDetailsListProps) {
  return (
    <dl className="space-y-3 text-sm sm:space-y-0">
      {rows.map((row) => (
        <div
          key={row.label}
          className="grid grid-cols-1 gap-1 border-b border-slate-100 pb-3 last:border-none last:pb-0 sm:grid-cols-[180px_1fr] sm:gap-x-3 sm:gap-y-2 sm:pb-2"
        >
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 sm:text-sm sm:normal-case sm:tracking-normal">
            {row.label}
          </dt>
          <dd className="m-0 break-words font-medium text-slate-800">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
