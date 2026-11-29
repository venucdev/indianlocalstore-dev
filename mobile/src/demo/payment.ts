// The one fact the pretend payment sheet and the in-app demo server share. It lives in a file of its
// own, with no imports, so the sheet (which every demo build has) doesn't drag the demo server in.

/** The signature the pretend sheet hands back for a payment that went through. */
export const DEMO_PAYMENT_SIGNATURE = "demo_signature_ok";
