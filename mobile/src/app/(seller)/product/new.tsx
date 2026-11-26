import { useRouter } from "expo-router";

import { NewProductForm } from "~/components/NewProductForm";
import { Screen } from "~/components/Screen";

export default function AddProduct() {
  const router = useRouter();

  return (
    <Screen topInset={false}>
      <NewProductForm
        onSaved={(product) =>
          router.replace({ pathname: "/product/[id]", params: { id: product.id } })
        }
      />
    </Screen>
  );
}
