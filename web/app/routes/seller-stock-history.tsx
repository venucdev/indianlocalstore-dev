import {
  formatDateTime,
  formatStockChange,
  STOCK_REASON_FILTERS,
  type StockLogReason,
} from "@ils/shared";
import clsx from "clsx";
import { useState } from "react";

import { Button } from "~/components/ui/Button";
import { FilterChip } from "~/components/ui/Chip";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { STOCK_HISTORY_PAGE_SIZE, useStockHistory } from "~/features/seller/stock-queries";

export default function SellerStockHistory() {
  const [reason, setReason] = useState<StockLogReason | "">("");
  const [page, setPage] = useState(1);
  const history = useStockHistory(reason, page);
  const pages = Math.max(1, Math.ceil((history.data?.count ?? 0) / STOCK_HISTORY_PAGE_SIZE));

  function pick(next: StockLogReason | "") {
    setReason(next);
    setPage(1);
  }

  return (
    <div className="page">
      <title>Stock history · IndianLocalStore</title>
      <PageHeader
        title="Stock history"
        subtitle="Every sale, restock and recount"
        fallbackTo="/seller/products"
      />

      <div className="scroller" role="group" aria-label="Filter by what happened">
        {STOCK_REASON_FILTERS.map((option) => (
          <FilterChip
            key={option.id || "all"}
            label={option.label}
            selected={reason === option.id}
            onClick={() => pick(option.id)}
          />
        ))}
      </div>

      {history.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your stock history"
          body="Check your connection and try again."
          action={<Button onClick={() => history.refetch()}>Try again</Button>}
        />
      ) : history.isPending ? (
        <p className="form-message" role="status">
          Loading…
        </p>
      ) : history.data.entries.length === 0 ? (
        <EmptyState
          icon="inventory_2"
          title="Nothing here yet"
          body="Sales, restocks and recounts show up as they happen."
        />
      ) : (
        <>
          <div className={clsx("table-wrap", history.isPlaceholderData && "report--stale")}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Product</th>
                  <th scope="col">What happened</th>
                  <th scope="col" className="data-table__num">
                    Change
                  </th>
                  <th scope="col" className="data-table__num">
                    Left
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.data.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTime(entry.at)}</td>
                    <th scope="row">
                      {entry.productName}
                      <span className="data-table__sub"> {entry.variantName}</span>
                    </th>
                    <td>
                      {entry.reasonLabel}
                      {entry.note && <span className="data-table__sub"> · {entry.note}</span>}
                    </td>
                    <td
                      className={clsx(
                        "data-table__num",
                        entry.change < 0 ? "stock-change--out" : "stock-change--in",
                      )}
                    >
                      {formatStockChange(entry.change)}
                    </td>
                    <td className="data-table__num">{entry.quantityAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <Button
                variant="text"
                icon="arrow_back"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span className="pager__label">
                Page {page} of {pages}
              </span>
              <Button variant="text" disabled={page === pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
