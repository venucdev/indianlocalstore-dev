import { useRef, useState } from "react";
import { Navigate } from "react-router";

import {
  KYC_KIND_LABEL,
  SHOP_STATUS_DISPLAY,
  describeMissing,
  statusExplanation,
  type KycKind,
  type KycOverview,
} from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { useAddDocument, useKyc, useRemoveDocument, useResubmit } from "~/features/seller/kyc";
import { useMyShop } from "~/features/seller/queries";
import { ApiError } from "~/lib/api-client";
import { UploadError, uploadImage } from "~/lib/upload";

export default function SellerVerification() {
  const shop = useMyShop();
  const kyc = useKyc();

  if (shop.isPending || (shop.data && kyc.isPending)) return <LoadingScreen />;
  if (!shop.data) return <Navigate to="/seller/setup" replace />;

  return (
    <div className="page page--narrow">
      <title>Verification · IndianLocalStore</title>
      <PageHeader
        title="Verification"
        subtitle="Papers we check before your shop goes live"
        fallbackTo="/seller"
      />
      {!kyc.data ? (
        <EmptyState
          icon="verified_user"
          title="We couldn't load this"
          body="Check your connection and try again."
          action={<Button onClick={() => kyc.refetch()}>Try again</Button>}
        />
      ) : (
        <Overview kyc={kyc.data} />
      )}
    </div>
  );
}

function Overview({ kyc }: { kyc: KycOverview }) {
  const resubmit = useResubmit();
  const explanation = statusExplanation(kyc.status, kyc.status_note);
  // After a rejection or while waiting, papers can still change; once live they are the record.
  const editable = kyc.status === "pending_kyc" || kyc.status === "rejected";

  return (
    <div className="stack stack--loose">
      <section className="notice" aria-label="Status">
        <Icon name="verified_user" filled />
        <span>
          <strong>{SHOP_STATUS_DISPLAY[kyc.status].label}.</strong>{" "}
          {explanation || "Your shop is live and shoppers can find it."}
        </span>
      </section>

      {editable && <p className="prose">{describeMissing(kyc.missing)}</p>}

      <ul className="kyc-list" role="list">
        {kyc.required.map((kind) => (
          <KindCard key={kind} kind={kind} kyc={kyc} editable={editable} />
        ))}
        <KindCard kind="other" kyc={kyc} editable={editable} />
      </ul>

      {kyc.status === "rejected" && (
        <div className="stack stack--tight">
          <Button
            block
            loading={resubmit.isPending}
            disabled={kyc.missing.length > 0}
            onClick={() => resubmit.mutate(undefined)}
          >
            Send for review again
          </Button>
          {resubmit.isError && (
            <p className="form-message form-message--error" role="alert">
              {resubmit.error instanceof ApiError
                ? resubmit.error.message
                : "We couldn't send it. Please try again."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function KindCard({ kind, kyc, editable }: { kind: KycKind; kyc: KycOverview; editable: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const add = useAddDocument();
  const remove = useRemoveDocument();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const documents = kyc.documents.filter((document) => document.kind === kind);
  const { title, hint } = KYC_KIND_LABEL[kind];

  async function handleChosen(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      const publicId = await uploadImage(file, "kyc_document");
      await add.mutateAsync({ kind, public_id: publicId });
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <li className="kyc-card">
      <div className="kyc-card__head">
        <Icon name={documents.length > 0 ? "check_circle" : "info"} filled={documents.length > 0} />
        <div>
          <h3 className="kyc-card__title">{title}</h3>
          <p className="kyc-card__hint">{hint}</p>
        </div>
      </div>

      {documents.map((document) => (
        <div key={document.id} className="kyc-card__file">
          <span>
            Sent{" "}
            {new Date(document.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
            })}
          </span>
          {editable && (
            <Button
              variant="text"
              disabled={remove.isPending}
              onClick={() => remove.mutate(document.id)}
            >
              Remove
            </Button>
          )}
        </div>
      ))}

      {editable && (
        <Button variant="tonal" loading={busy} onClick={() => input.current?.click()}>
          {documents.length > 0 ? "Add another photo" : "Add photo"}
        </Button>
      )}
      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        aria-label={`Choose a photo for ${title.toLowerCase()}`}
        onChange={(event) => void handleChosen(event.target.files?.[0])}
      />
    </li>
  );
}
