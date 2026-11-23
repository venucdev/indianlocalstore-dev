import clsx from "clsx";
import { Link } from "react-router";

import { formatRelativeTime } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { useNotifications } from "~/features/notifications/notifications-context";

export default function Notifications() {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();

  return (
    <div className="page page--medium">
      <title>Notifications · IndianLocalStore</title>
      <PageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : undefined}
        fallbackTo="/"
        actions={
          unreadCount > 0 ? (
            <Button variant="text" icon="done_all" onClick={markAllRead}>
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon="notifications"
          title="You're all caught up"
          body="Order updates and offers from shops near you will show up here."
        />
      ) : (
        <ul className="notification-list" role="list">
          {notifications.map((item) => (
            <li key={item.id}>
              <Link
                to={item.to}
                className={clsx("notification", !item.read && "notification--unread")}
                onClick={() => markRead(item.id)}
              >
                <span className="notification__icon">
                  <Icon name={item.icon} />
                </span>
                <span className="notification__text">
                  <span className="notification__title">
                    {item.title}
                    {!item.read && <span className="visually-hidden"> (unread)</span>}
                  </span>
                  <span className="notification__body">{item.body}</span>
                  <span className="notification__time">{formatRelativeTime(item.at)}</span>
                </span>
                {!item.read && <span className="notification__dot" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
