import { TERMS_OF_USE } from "@ils/shared";

import { LegalPage } from "~/features/legal/LegalPage";

export default function Terms() {
  return <LegalPage document={TERMS_OF_USE} />;
}
