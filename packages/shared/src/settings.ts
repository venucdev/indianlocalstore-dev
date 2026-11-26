export type NotificationKey = "push_orders" | "email_orders" | "push_chat";

/** What each notification setting means, in the order they are shown. */
export const NOTIFICATION_SETTINGS: { key: NotificationKey; label: string; description: string }[] =
  [
    {
      key: "push_orders",
      label: "Order alerts on my phone",
      description: "New orders, order updates, refunds and low stock.",
    },
    {
      key: "email_orders",
      label: "Order emails",
      description: "A receipt for each order and a note when a refund starts.",
    },
    {
      key: "push_chat",
      label: "Message alerts on my phone",
      description: "When a shop or a customer writes to you.",
    },
  ];

/** The settings as the server sends them, with anything missing counted as on. */
export function withDefaults(
  preferences: Partial<Record<string, boolean>> | undefined,
): Record<NotificationKey, boolean> {
  return {
    push_orders: preferences?.push_orders ?? true,
    email_orders: preferences?.email_orders ?? true,
    push_chat: preferences?.push_chat ?? true,
  };
}

/** Whether the form differs from what is saved, so Save can stay off until something changes. */
export function profileChanged(
  saved: { full_name: string; phone: string | null },
  form: { fullName: string; phone: string },
): boolean {
  return form.fullName.trim() !== saved.full_name || form.phone.trim() !== (saved.phone ?? "");
}
