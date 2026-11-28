/**
 * The privacy policy and terms of use, as data, so the website and the phone app show the same
 * words. The wording follows docs/legal/*-DRAFT.md, which was written from what the app does.
 *
 * Before real users arrive: have a lawyer read it, fill LEGAL_DETAILS below, and set
 * LEGAL_IS_DRAFT to false (that removes the "draft" notice from both pages).
 */

/** True until a lawyer has approved the text and the details below are filled in. */
export const LEGAL_IS_DRAFT = true;

/** The business details the two pages quote. Replace each [BRACKET] with the real value. */
export const LEGAL_DETAILS = {
  lastUpdated: "[DATE]",
  businessName: "[BUSINESS NAME]",
  address: "[ADDRESS], India",
  privacyEmail: "[PRIVACY EMAIL]",
  contactEmail: "[CONTACT EMAIL]",
  commissionPercent: "[PERCENT]",
  payoutSchedule: "[ON WHAT SCHEDULE]",
  courtCity: "[CITY]",
  grievanceName: "[NAME]",
  grievanceEmail: "[EMAIL]",
  grievancePhone: "[PHONE]",
  answerWithinDays: "30",
  grievanceAcknowledge: "48 hours",
  grievanceResolve: "15 days",
};

export type LegalSection = {
  heading: string;
  /** Paragraphs, shown first. */
  paragraphs?: string[];
  /** A bulleted list, shown after the paragraphs. */
  items?: string[];
};

export type LegalDocument = {
  slug: "privacy" | "terms";
  title: string;
  /** One line shown under the title. */
  summary: string;
  sections: LegalSection[];
};

const d = LEGAL_DETAILS;

export const PRIVACY_POLICY: LegalDocument = {
  slug: "privacy",
  title: "Privacy policy",
  summary:
    "What we collect, why, who else sees it, and what you can ask us to do. We do not sell your data and we do not show advertising.",
  sections: [
    {
      heading: "Who we are",
      paragraphs: [
        `${d.businessName}, ${d.address}. Contact: ${d.privacyEmail}.`,
        'IndianLocalStore ("the app") connects people with shops near them.',
      ],
    },
    {
      heading: "What we collect",
      items: [
        "Name, email and mobile number: to make your account, send order updates, and let a shop reach you about an order. Collected when you sign up.",
        "Password: to sign you in. We keep only a scrambled form of it, never the password itself.",
        "Delivery addresses and their map position: to show shops that deliver to you, and so a shop can deliver. Collected when you save an address.",
        'Your location, only while you use the app and only if you allow it: to show shops near you. Collected when you tap "use my location".',
        "Orders (items, amounts, status, notes): to run your order, give you history, and settle money with the shop.",
        "Chat messages between you and a shop: so you can talk about an order.",
        "Reviews you write: to show other shoppers how a shop did.",
        "Payment details: card, UPI and bank details go straight to Razorpay. We never see or store them. We keep only the payment's reference and status.",
        "Shop owners: shop details, and photos of ID and shop papers (KYC), to check a shop is real before it sells.",
        "Device push token: to send notifications to your phone, if you allow them.",
        "Crash reports: to find and fix bugs. They contain no name, email or phone.",
      ],
    },
    {
      heading: "Who else handles it",
      paragraphs: [
        "We use these companies to run the service. Each only gets what it needs for its job.",
      ],
      items: [
        "Razorpay: takes online payments and refunds.",
        "Cloudinary: stores pictures (shop and product photos, and shop owners' KYC papers, which are kept private).",
        "Supabase: holds our database.",
        "Render and Vercel: run our servers and website.",
        "Brevo: sends our emails (verification codes, receipts).",
        "Expo: delivers push notifications.",
        "Sentry: receives crash reports.",
        "A shop sees your name, phone number and delivery address for the orders you place with it, and the messages you send it. Nobody else does.",
      ],
    },
    {
      heading: "How long we keep it",
      items: [
        "Account and order records: while your account is open, and afterwards for as long as the law requires us to keep accounting records.",
        "Read notifications: 90 days.",
        "Shop KYC papers: while the shop is active, and for a limited time after it closes.",
      ],
    },
    {
      heading: "Your choices and rights",
      paragraphs: [
        `You can ask us to show you what we hold about you, correct it, or delete your account. Email ${d.privacyEmail}; we will answer within ${d.answerWithinDays} days.`,
        "Deleting an account removes your personal details, but we must keep the money side of past orders.",
        "You can turn notifications off in the app's settings, and location off in your phone's settings.",
      ],
    },
    {
      heading: "Children",
      paragraphs: [
        "The app is not meant for anyone under 18, and we do not knowingly collect their data.",
      ],
    },
    {
      heading: "Security",
      paragraphs: [
        "Connections are encrypted. Passwords are stored scrambled. KYC papers are private files that only our team can open, through links that expire in minutes.",
        "No system is perfectly safe. If something affecting you goes wrong, we will tell you and the authorities as the law requires.",
      ],
    },
    {
      heading: "Changes",
      paragraphs: [
        "If we change this page in a way that matters, we will tell you in the app before it applies.",
      ],
    },
    {
      heading: "Grievance officer",
      paragraphs: [
        `${d.grievanceName}, ${d.grievanceEmail}, ${d.grievancePhone}. As required by Indian law, we will acknowledge a complaint within ${d.grievanceAcknowledge} and resolve it within ${d.grievanceResolve}.`,
      ],
    },
  ],
};

export const TERMS_OF_USE: LegalDocument = {
  slug: "terms",
  title: "Terms of use",
  summary:
    "How IndianLocalStore works: shops are independent sellers, and these are the rules for shoppers and shop owners.",
  sections: [
    {
      heading: "What we are",
      paragraphs: [
        `Operator: ${d.businessName}, ${d.address}. ${d.contactEmail}.`,
        "IndianLocalStore is a marketplace. We help shoppers find nearby shops and place orders with them. Each shop is an independent seller. The sale is between you and the shop. We run the app, take payments for online orders, and set the rules below.",
      ],
    },
    {
      heading: "Accounts",
      items: [
        "You must be 18 or older and give true details.",
        "Keep your password to yourself. You are responsible for what happens on your account.",
        "One person, one account. A shop owner who also shops uses a separate shopper account.",
        "We may suspend or close an account that breaks these terms or puts others at risk.",
      ],
    },
    {
      heading: "Shopping",
      items: [
        "Prices, stock and delivery rules are set by each shop. A shop may refuse or cancel an order, for example if an item turns out to be unavailable. If you paid online you are refunded in full.",
        "You can cancel an order yourself until the shop accepts it.",
        "Delivery times are the shop's estimate.",
        "Coupon codes belong to the shop that issued them, work only there, and follow the limits shown.",
      ],
    },
    {
      heading: "Payments and refunds",
      items: [
        "Online payments are processed by Razorpay. We never see your card or bank details.",
        "Cash orders are paid to the shop when you receive the order.",
        "If something is wrong with a delivered order (wrong, damaged or missing items), request a refund from the order's page within 7 days of delivery for online orders. We review each request and may refund all or part of the amount, or decline it with a reason. Refunds go back to the original payment method and can take 5 to 7 working days to appear.",
        "For cash orders, please contact the shop directly.",
      ],
    },
    {
      heading: "For shop owners",
      items: [
        "You must give true details and papers (KYC). We may refuse or remove a shop that we cannot verify.",
        "You are responsible for your products being lawful and as described, for any licences your goods need (for example food), and for taxes on your sales.",
        `We charge a commission of ${d.commissionPercent}% on the value of each delivered order (after any coupon). For online orders we pass on the rest to your bank account ${d.payoutSchedule}; for cash orders you keep the money and owe us the commission, which is set against what we owe you.`,
        "You must not take a customer's payment outside the app to avoid the commission.",
        "Reviews are the shopper's honest opinion. You may reply to them once, politely. You may not remove or pay for reviews.",
      ],
    },
    {
      heading: "Things you must not do",
      paragraphs: [
        "Misuse the app, post unlawful or abusive content, try to break into it, copy it at scale, or use it to harass anyone.",
      ],
    },
    {
      heading: "Our responsibility",
      paragraphs: [
        "We try to keep the app running but cannot promise it will never be down. To the extent the law allows, we are not responsible for what a shop sells or delivers. Nothing here limits rights you have under Indian consumer law.",
      ],
    },
    {
      heading: "Changes, law and disputes",
      paragraphs: [
        `We may update these terms and will tell you in the app first. Indian law applies. Disputes go to the courts at ${d.courtCity}.`,
        `For complaints, write to our grievance officer: ${d.grievanceName}, ${d.grievanceEmail}, ${d.grievancePhone}.`,
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS = { privacy: PRIVACY_POLICY, terms: TERMS_OF_USE } as const;

export const LEGAL_DRAFT_NOTICE =
  "Draft text: still to be reviewed and completed before launch. Details in [BRACKETS] are placeholders.";
