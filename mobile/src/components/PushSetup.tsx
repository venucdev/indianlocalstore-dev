import { useRouter } from "expo-router";
import { useEffect } from "react";

import {
  configureForegroundDisplay,
  Notifications,
  registerDevice,
} from "~/features/notifications/push";
import { routeFor } from "~/features/notifications/routes";
import { useAuth } from "~/lib/auth";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/**
 * Renders nothing. Once someone is signed in it registers this phone for push notifications, and
 * a tap on one opens the order or chat it is about.
 */
export function PushSetup() {
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    configureForegroundDisplay();
  }, []);

  useEffect(() => {
    if (status === "authenticated") void registerDevice();
  }, [status, user?.id]);

  useEffect(() => {
    if (!Notifications || status !== "authenticated") return;

    const open = (data: Record<string, unknown> | undefined) => {
      const href = routeFor(
        {
          orderId: text(data?.order_id),
          conversationId: text(data?.conversation_id),
          kind: text(data?.kind) as never,
        },
        user?.role,
      );
      if (href) router.push(href);
    };

    // A tap while the app is running or in the background...
    const subscription = Notifications.addNotificationResponseReceivedListener((response) =>
      open(response.notification.request.content.data),
    );
    // ...and a tap that opened the app from closed.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) open(response.notification.request.content.data);
    });
    return () => subscription.remove();
  }, [status, user?.role, router]);

  return null;
}
