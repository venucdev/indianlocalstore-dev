import {
  barFractions,
  formatDateTime,
  formatDay,
  formatINR,
  presetRange,
  RANGE_PRESETS,
  type Financials,
  type RangePreset,
} from "@ils/shared";
import { useState } from "react";

import { Button } from "~/components/ui/Button";
import { FilterChip } from "~/components/ui/Chip";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { useFinancials } from "~/features/seller/report-queries";

export default function SellerFinancials() {
  const [preset, setPreset] = useState<RangePreset>("7d");
  const range = presetRange(preset);
  const report = useFinancials(range);

  return (
    <div className="page">
      <title>Financials · IndianLocalStore</title>
      <PageHeader
        title="Financials"
        subtitle="Orders count once they are delivered"
        fallbackTo="/seller"
      />

      <div className="scroller" role="group" aria-label="Date range">
        {RANGE_PRESETS.map((option) => (
          <FilterChip
            key={option.id}
            label={option.label}
            selected={preset === option.id}
            onClick={() => setPreset(option.id)}
          />
        ))}
      </div>

      {report.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your figures"
          body="Check your connection and try again."
          action={<Button onClick={() => report.refetch()}>Try again</Button>}
        />
      ) : report.isPending ? (
        <p className="form-message" role="status">
          Loading your figures…
        </p>
      ) : (
        <Report report={report.data} stale={report.isPlaceholderData} />
      )}
    </div>
  );
}

function Report({ report, stale }: { report: Financials; stale: boolean }) {
  return (
    <div className={stale ? "stack report--stale" : "stack"}>
      <section className="stat-row stat-row--four" aria-label="Totals">
        <Total label="Gross sales" value={report.gross} />
        <Total label="Platform fee" value={report.commission} />
        <Total label="Refunds" value={report.refunds} />
        <Total label="You receive" value={report.net} strong />
      </section>

      {report.orderCount === 0 ? (
        <EmptyState
          icon="receipt_long"
          title="No delivered orders in this time"
          body="Delivered orders show up here with what you earn from each."
        />
      ) : (
        <>
          <DailyChart report={report} />
          <section className="stack" aria-labelledby="orders-heading">
            <h2 className="section__title" id="orders-heading">
              Orders
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Delivered</th>
                    <th scope="col" className="data-table__num">
                      Total
                    </th>
                    <th scope="col" className="data-table__num">
                      Fee
                    </th>
                    <th scope="col" className="data-table__num">
                      You receive
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.orders.map((order) => (
                    <tr key={order.id}>
                      <th scope="row">{order.number}</th>
                      <td>{formatDateTime(order.deliveredAt)}</td>
                      <td className="data-table__num">{formatINR(order.total)}</td>
                      <td className="data-table__num">{formatINR(order.commission)}</td>
                      <td className="data-table__num">{formatINR(order.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Total({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className={strong ? "stat stat--strong" : "stat"}>
      <span className="stat__value">{formatINR(value)}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}

const BAR_AREA = 120;

// A plain SVG chart: one bar per day for what the shop receives. No chart library needed.
function DailyChart({ report }: { report: Financials }) {
  const fractions = barFractions(report.days.map((day) => day.net));
  const slot = 100 / report.days.length;
  const description = report.days
    .map((day) => `${formatDay(day.date)}: ${formatINR(day.net)}`)
    .join(", ");

  return (
    <section className="stack" aria-labelledby="daily-heading">
      <h2 className="section__title" id="daily-heading">
        Day by day
      </h2>
      <figure className="bar-chart">
        <svg
          viewBox={`0 0 100 ${BAR_AREA + 14}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`What you receive each day. ${description}`}
        >
          {report.days.map((day, index) => {
            const height = Math.max(fractions[index] * BAR_AREA, day.net > 0 ? 2 : 0);
            return (
              <rect
                key={day.date}
                className="bar-chart__bar"
                x={index * slot + slot * 0.15}
                width={slot * 0.7}
                y={BAR_AREA - height}
                height={height}
                rx={1}
              />
            );
          })}
        </svg>
        <figcaption className="bar-chart__labels" aria-hidden="true">
          <span>{formatDay(report.days[0].date)}</span>
          <span>{formatDay(report.days[report.days.length - 1].date)}</span>
        </figcaption>
      </figure>
    </section>
  );
}
