import { PRIVACY_POLICY } from "@ils/shared";

import { LegalPage } from "~/features/legal/LegalPage";

export default function Privacy() {
  return <LegalPage document={PRIVACY_POLICY} />;
}
