import clsx from "clsx";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { formatINR, lowStockCount } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { FilterChip } from "~/components/ui/Chip";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { PageHeader } from "~/components/ui/PageHeader";
import { useMyProducts, useUpdateProduct } from "~/features/seller/queries";
import type { SellerProduct } from "~/features/seller/types";
import { toneClassName, toneForKey } from "~/lib/tone";
import { useDebouncedValue } from "~/lib/use-debounced-value";

const PAGE_SIZE = 20;

export default function SellerProducts() {
  const [params, setParams] = useSearchParams();
  const lowOnly = params.get("low") === "1";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const text = useDebouncedValue(search.trim());

  const products = useMyProducts({ text, lowStock: lowOnly }, page);
  const rows = products.data?.results ?? [];
  const total = products.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function showLowOnly(next: boolean) {
    setPage(1);
    setParams(next ? { low: "1" } : {}, { replace: true });
  }

  return (
    <div className="page">
      <title>Products · IndianLocalStore</title>
      <PageHeader
        title="Products"
        subtitle={products.data ? `${total} ${total === 1 ? "product" : "products"}` : undefined}
        fallbackTo="/seller"
        actions={
          <>
            <ButtonLink to="/seller/stock-history" variant="text" icon="receipt_long">
              Stock history
            </ButtonLink>
            <ButtonLink to="/seller/products/new" icon="add">
              Add product
            </ButtonLink>
          </>
        }
      />

      <div className="inline-search">
        <Icon name="search" />
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search your products"
          aria-label="Search your products"
        />
        {search && <IconButton icon="close" label="Clear search" onClick={() => setSearch("")} />}
      </div>

      <div className="scroller" role="group" aria-label="Filter products">
        <FilterChip label="All" selected={!lowOnly} onClick={() => showLowOnly(false)} />
        <FilterChip
          label="Running low"
          icon="warning"
          selected={lowOnly}
          onClick={() => showLowOnly(true)}
        />
      </div>

      {products.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your products"
          body="Check your connection and try again."
          action={<Button onClick={() => products.refetch()}>Try again</Button>}
        />
      ) : products.isPending ? (
        <p className="form-message" role="status">
          Loading your products…
        </p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inventory_2"
          title={text || lowOnly ? "No products match" : "Add your first product"}
          body={
            text || lowOnly
              ? "Try a different word or clear the filter."
              : "Products appear to shoppers once your shop is approved."
          }
          action={
            text || lowOnly ? undefined : (
              <ButtonLink to="/seller/products/new" icon="add">
                Add a product
              </ButtonLink>
            )
          }
        />
      ) : (
        <>
          <ul
            className={clsx("product-rows", products.isPlaceholderData && "product-rows--stale")}
            role="list"
          >
            {rows.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>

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

function ProductRow({ product }: { product: SellerProduct }) {
  const update = useUpdateProduct(product.id);
  const active = product.variants.filter((variant) => variant.is_active);
  const lowest =
    active.length > 0 ? Math.min(...active.map((v) => Number(v.sale_price ?? v.price))) : null;
  const units = active.reduce((sum, variant) => sum + variant.stock_quantity, 0);
  const low = lowStockCount(product);

  return (
    <li className={clsx("product-row", !product.is_available && "product-row--hidden")}>
      <Link to={`/seller/products/${product.id}`} className="product-row__link">
        <span className={clsx("product-row__art", toneClassName(toneForKey(product.id)))}>
          <Icon name="inventory_2" filled />
        </span>
        <span className="product-row__text">
          <span className="product-row__name">{product.name}</span>
          <span className="product-row__meta">
            {product.brand && `${product.brand} · `}
            {active.length} {active.length === 1 ? "size" : "sizes"}
            {lowest !== null && ` · from ${formatINR(lowest)}`}
          </span>
          <span className="product-row__stock">
            <span className={clsx("stock-pill", (units === 0 || low > 0) && "stock-pill--low")}>
              {units === 0 ? "Out of stock" : `${units} in stock`}
            </span>
            {low > 0 && units > 0 && <span className="stock-control__hint">{low} running low</span>}
          </span>
        </span>
      </Link>
      <label className="product-row__toggle">
        <span className="visually-hidden">Show {product.name} to shoppers</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={product.is_available}
          disabled={update.isPending}
          onChange={(event) => update.mutate({ is_available: event.target.checked })}
        />
      </label>
    </li>
  );
}
