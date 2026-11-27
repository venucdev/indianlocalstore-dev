import { describeBalance, formatINR, type Ledger } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { useLedger } from "~/features/seller/extras-queries";

export default function SellerPayouts() {
  const ledger = useLedger();

  return (
    <div className="page">
      <title>Payouts · IndianLocalStore</title>
      <PageHeader
        title="Payouts"
        subtitle="What you have earned from online orders, and what we have sent you"
        fallbackTo="/seller"
      />

      {ledger.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your payouts"
          body="Check your connection and try again."
          action={<Button onClick={() => ledger.refetch()}>Try again</Button>}
        />
      ) : ledger.isPending ? (
        <p className="form-message" role="status">
          Loading…
        </p>
      ) : (
        <Details ledger={ledger.data} />
      )}
    </div>
  );
}

function Details({ ledger }: { ledger: Ledger }) {
  return (
    <div className="stack">
      <section className="stat stat--strong" aria-label="Balance">
        <span className="stat__value">{formatINR(Math.abs(ledger.balance))}</span>
        <span className="stat__label">{describeBalance(ledger.balance)}</span>
      </section>

      <section className="stat-row stat-row--four" aria-label="How it adds up">
        <Line label="Earned from online orders" value={ledger.earnedOnline} />
        <Line label="Refunded to shoppers" value={-ledger.refunded} />
        <Line label="Commission on cash orders" value={-ledger.commissionOnCash} />
        <Line label="Already paid to you" value={-ledger.paidOut} />
      </section>

      <p className="form-message">
        Only delivered orders count. Online orders are paid to us first, so we send you the order
        total less our commission. Cash orders are paid to you directly, so the commission on them
        is taken from what we owe you.
      </p>

      <section className="stack" aria-labelledby="payouts-heading">
        <h2 className="section__title" id="payouts-heading">
          Transfers to your bank
        </h2>
        {ledger.payouts.length === 0 ? (
          <EmptyState
            icon="payments"
            title="No transfers yet"
            body="When we send you money, it is listed here with the bank reference."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Reference</th>
                  <th scope="col" className="data-table__num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {ledger.payouts.map((payout) => (
                  <tr key={payout.id}>
                    <th scope="row">{payout.paidOn}</th>
                    <td>{payout.reference || "—"}</td>
                    <td className="data-table__num">{formatINR(payout.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <span className="stat__value">{value < 0 ? `−${formatINR(-value)}` : formatINR(value)}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}
