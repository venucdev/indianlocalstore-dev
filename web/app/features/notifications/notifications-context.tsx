import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { useAuth } from "~/features/auth/auth-context";
import { newId } from "~/lib/id";
import { usePersistedState } from "~/lib/storage";

// TODO(T-4.1, T-5.11): in-browser feed; replace with GET /me/notifications/ and push.

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  /** Material Symbol shown in the feed. */
  icon: string;
  /** Route to open when the notification is tapped. */
  to: string;
  at: string;
  read: boolean;
}

export type NewNotification = Pick<AppNotification, "title" | "body" | "icon" | "to">;

interface NotificationsContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  /** Whether the panel under the bell is showing. Lives here so other screens can open it. */
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  notify: (notification: NewNotification) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const seedNotifications: AppNotification[] = [
  {
    id: "seed-welcome",
    title: "Welcome to IndianLocalStore",
    body: "Shops on your street are now a few taps away. Pick your area to see who delivers to you.",
    icon: "storefront",
    to: "/location",
    at: minutesAgo(180),
    read: false,
  },
  {
    id: "seed-offer",
    title: "Up to 25% off staples",
    body: "Rice, dal and oil from Lakshmi General Store are on offer this week.",
    icon: "sell",
    to: "/shops/lakshmi-general-store",
    at: minutesAgo(60 * 20),
    read: false,
  },
  {
    id: "seed-delivered",
    title: "Order delivered",
    body: "Your order ILS-7K2M9Q from Lakshmi General Store was delivered. Enjoy!",
    icon: "check_circle",
    to: "/orders/seed-1",
    at: minutesAgo(60 * 49),
    read: true,
  },
];

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [panelOpen, setPanelOpen] = useState(false);
  const [notifications, setNotifications] = usePersistedState(
    `ils.notifications.${user?.id ?? "guest"}`,
    seedNotifications,
  );

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount: notifications.filter((item) => !item.read).length,
      panelOpen,
      setPanelOpen,
      notify: (notification) => {
        const entry: AppNotification = {
          ...notification,
          id: newId(),
          at: new Date().toISOString(),
          read: false,
        };
        setNotifications((current) => [entry, ...current].slice(0, 50));
      },
      markRead: (id) => {
        setNotifications((current) => current.map((item) => (item.id === id ? { ...item, read: true } : item)));
      },
      markAllRead: () => {
        setNotifications((current) => current.map((item) => ({ ...item, read: true })));
      },
    }),
    [notifications, setNotifications, panelOpen],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications must be used inside <NotificationsProvider>");
  }
  return context;
}
