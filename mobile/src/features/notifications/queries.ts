import { toNotificationFeed, type ApiNotificationPage } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// There is no push yet, so open screens check for news now and then.
const CHECK_EVERY_MS = 20_000;

export function useNotificationFeed() {
  const { user } = useAuth();
  return useQuery({
    // The user id is part of the key, so one person's messages are never shown to the next.
    queryKey: ["notifications", user?.id],
    queryFn: () => api<ApiNotificationPage>("/me/notifications/?page_size=50"),
    enabled: Boolean(user),
    refetchInterval: CHECK_EVERY_MS,
    select: toNotificationFeed,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const key = ["notifications", user?.id] as const;

  return useMutation({
    mutationFn: (body: { ids: string[] } | { all: true }) =>
      api<{ updated: number }>("/me/notifications/mark-read/", { method: "POST", body }),
    // The list updates at once; the server catches up behind it.
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ApiNotificationPage>(key);
      if (previous) {
        const ids = "ids" in body ? new Set(body.ids) : null;
        const newlyRead = previous.results.filter(
          (item) => !item.read && (!ids || ids.has(item.id)),
        );
        queryClient.setQueryData<ApiNotificationPage>(key, {
          ...previous,
          results: previous.results.map((item) =>
            !ids || ids.has(item.id) ? { ...item, read: true } : item,
          ),
          unread_count: Math.max(0, previous.unread_count - newlyRead.length),
        });
      }
      return { previous };
    },
    onError: (_error, _body, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
