import { useState } from "react";
import { Navigate } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { PhotoPicker } from "~/features/seller/PhotoPicker";
import { ShopForm } from "~/features/seller/ShopForm";
import { useMyShop, useUpdateShop } from "~/features/seller/queries";

export default function SellerShopSettings() {
  const shop = useMyShop();
  const update = useUpdateShop();
  const [savedAt, setSavedAt] = useState<number>();

  if (shop.isPending) return <LoadingScreen />;
  if (!shop.data) return <Navigate to="/seller/setup" replace />;

  return (
    <div className="page page--narrow">
      <title>My shop · IndianLocalStore</title>
      <PageHeader
        title="My shop"
        subtitle="Details, delivery and opening hours"
        fallbackTo="/seller"
      />

      {savedAt && (
        <p key={savedAt} className="notice notice--success" role="status">
          <Icon name="check_circle" filled />
          Your changes are saved.
        </p>
      )}

      <section className="stack" aria-labelledby="photos-heading">
        <h2 className="section__title" id="photos-heading">
          Photos
        </h2>
        <PhotoPicker
          label="Shop logo"
          hint="A square photo of your sign or logo. Shoppers see it in the shop list."
          purpose="shop_logo"
          imageUrl={shop.data.logo_url}
          onUploaded={(publicId) => update.mutateAsync({ logo_public_id: publicId })}
          onRemove={() => update.mutateAsync({ logo_public_id: "" })}
        />
        <PhotoPicker
          label="Shop banner"
          hint="A wide photo of your shop front or shelves, shown at the top of your page."
          purpose="shop_banner"
          imageUrl={shop.data.banner_url}
          onUploaded={(publicId) => update.mutateAsync({ banner_public_id: publicId })}
          onRemove={() => update.mutateAsync({ banner_public_id: "" })}
        />
      </section>

      <ShopForm
        shop={shop.data}
        onSaved={() => {
          setSavedAt(Date.now());
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}
