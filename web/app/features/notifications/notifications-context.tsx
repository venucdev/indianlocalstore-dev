import {
  notificationIcon,
  toNotificationFeed,
  type ApiNotificationPage,
  type NotificationFeed,
} from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

/** One row in the bell's panel, ready to draw. */
export interface AppNotification {
  id: string;
  title: string;
  body: string;
  icon: string;
  to: string;
  at: string;
  read: boolean;
}

interface NotificationsContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  /** Whether the panel under the bell is showing. Lives here so other screens can open it. */
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

// There is no push in the browser, so the bell checks for news now and then.
const CHECK_EVERY_MS = 20_000;

// Without a place of its own to go to, a message opens the person's orders.
const FALLBACK_ROUTE = "/orders";

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [panelOpen, setPanelOpen] = useState(false);

  // The user id is part of the key, so one person's messages are never shown to the next.
  const key = useMemo(() => ["notifications", user?.id] as const, [user?.id]);
  const feed = useQuery({
    queryKey: key,
    queryFn: () => api<ApiNotificationPage>("/me/notifications/?page_size=50"),
    enabled: Boolean(user),
    refetchInterval: CHECK_EVERY_MS,
    select: toNotificationFeed,
  });

  const markRead = useMutation({
    mutationFn: (body: { ids: string[] } | { all: true }) =>
      api<{ updated: number }>("/me/notifications/mark-read/", { method: "POST", body }),
    // The panel updates at once; the server catches up behind it.
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ApiNotificationPage>(key);
      if (previous) {
        const ids = "ids" in body ? new Set(body.ids) : null;
        const unread = previous.results.filter((item) => !item.read && (!ids || ids.has(item.id)));
        queryClient.setQueryData<ApiNotificationPage>(key, {
          ...previous,
          results: previous.results.map((item) =>
            !ids || ids.has(item.id) ? { ...item, read: true } : item,
          ),
          unread_count: Math.max(0, previous.unread_count - unread.length),
        });
      }
      return { previous };
    },
    onError: (_error, _body, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const value = useMemo<NotificationsContextValue>(() => {
    const data: NotificationFeed = feed.data ?? { notifications: [], unreadCount: 0 };
    return {
      notifications: data.notifications.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        icon: notificationIcon(item),
        to: item.route ?? FALLBACK_ROUTE,
        at: item.at,
        read: item.read,
      })),
      unreadCount: data.unreadCount,
      panelOpen,
      setPanelOpen,
      markRead: (id) => markRead.mutate({ ids: [id] }),
      markAllRead: () => markRead.mutate({ all: true }),
    };
    // `markRead.mutate` is stable; the mutation object itself is not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.data, panelOpen, markRead.mutate]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications must be used inside <NotificationsProvider>");
  }
  return context;
}
