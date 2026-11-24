import clsx from "clsx";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";

import { formatRelativeTime } from "@ils/shared";

import { Badge } from "~/components/ui/Badge";
import { Button } from "~/components/ui/Button";
import { FilterChip } from "~/components/ui/Chip";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { useMediaQuery } from "~/lib/use-media-query";
import { useNotifications, type AppNotification } from "./notifications-context";

// The popover sits under the bell from this width up; below it the panel is a bottom sheet.
const WIDE_SCREEN = "(width >= 600px)";
const GAP_FROM_BELL_PX = 8;
const EDGE_MARGIN_PX = 12;

type Kind = "success" | "warning" | "offer" | "update";

function kindOf(icon: string): Kind {
  if (icon === "check_circle") return "success";
  if (icon === "cancel") return "warning";
  if (icon === "sell") return "offer";
  return "update";
}

type Tab = "all" | "unread";

export function NotificationsMenu() {
  const { unreadCount, panelOpen, setPanelOpen } = useNotifications();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const close = useCallback(() => setPanelOpen(false), [setPanelOpen]);

  // The bell rings when it first shows something unread, and again whenever something new arrives.
  const [ringing, setRinging] = useState(false);
  const previousCount = useRef(0);
  useEffect(() => {
    const gotMore = unreadCount > previousCount.current;
    previousCount.current = unreadCount;
    if (!gotMore) return;
    setRinging(true);
    const timer = window.setTimeout(() => setRinging(false), 1400);
    return () => window.clearTimeout(timer);
  }, [unreadCount]);

  return (
    <span ref={anchorRef} className="notif-anchor">
      <IconButton
        icon={unreadCount > 0 ? "notifications_active" : "notifications"}
        filledIcon={unreadCount > 0}
        label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        badge={unreadCount > 0 ? <Badge count={unreadCount} /> : undefined}
        className={clsx(
          "notif-bell",
          unreadCount > 0 && "notif-bell--unread",
          ringing && "notif-bell--ringing",
        )}
        aria-haspopup="dialog"
        aria-expanded={panelOpen}
        onClick={() => setPanelOpen(!panelOpen)}
      />
      {panelOpen &&
        createPortal(
          <NotificationsPanel anchor={anchorRef.current} onClose={close} />,
          document.body,
        )}
    </span>
  );
}

function NotificationsPanel({
  anchor,
  onClose,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const { pathname } = useLocation();
  const wide = useMediaQuery(WIDE_SCREEN);
  const [tab, setTab] = useState<Tab>("all");
  const panelRef = useRef<HTMLDivElement>(null);

  // Where to put the popover: just under the bell, never past the screen edge.
  const [position] = useState<CSSProperties | undefined>(() => {
    if (!anchor) return undefined;
    const box = anchor.getBoundingClientRect();
    return {
      top: box.bottom + GAP_FROM_BELL_PX,
      right: Math.max(EDGE_MARGIN_PX, window.innerWidth - box.right - EDGE_MARGIN_PX),
    };
  });

  // Close when moving to another page. The first pathname is the page it was opened on.
  const openedOn = useRef(pathname);
  useEffect(() => {
    if (pathname !== openedOn.current) onClose();
  }, [pathname, onClose]);

  // Move focus into the panel when it opens.
  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    const bell = anchor?.querySelector("button");

    function close(returnFocus: boolean) {
      onClose();
      if (returnFocus) bell?.focus();
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") close(true);
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !anchor?.contains(target)) close(false);
    }
    const onResize = () => close(false);

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
    };
  }, [anchor, onClose]);

  // The sheet covers the page, so the page behind it shouldn't scroll.
  useEffect(() => {
    if (wide) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [wide]);

  // Keep Tab inside the sheet, which behaves like a dialog.
  function keepFocusInside(event: KeyboardEvent) {
    if (wide || event.key !== "Tab" || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll<HTMLElement>(
      "a[href], button:not(:disabled)",
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const visible = tab === "unread" ? notifications.filter((item) => !item.read) : notifications;
  const fresh = visible.filter((item) => !item.read);
  const earlier = visible.filter((item) => item.read);

  function open(item: AppNotification) {
    markRead(item.id);
    onClose();
  }

  return (
    <>
      {!wide && <div className="notif-scrim" aria-hidden="true" />}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={!wide}
        aria-labelledby="notif-title"
        tabIndex={-1}
        className={clsx("notif-panel", wide ? "notif-panel--popover" : "notif-panel--sheet")}
        style={wide ? position : undefined}
        onKeyDown={keepFocusInside}
      >
        {!wide && <span className="notif-panel__handle" aria-hidden="true" />}

        <header className="notif-panel__header">
          <h2 id="notif-title" className="notif-panel__title">
            Notifications
            {unreadCount > 0 && <span className="notif-panel__count">{unreadCount} new</span>}
          </h2>
          {!wide && <IconButton icon="close" label="Close notifications" onClick={onClose} />}
        </header>

        <div className="notif-panel__toolbar">
          <div className="notif-panel__tabs" role="group" aria-label="Show">
            <FilterChip label="All" selected={tab === "all"} onClick={() => setTab("all")} />
            <FilterChip
              label={unreadCount > 0 ? `Unread · ${unreadCount}` : "Unread"}
              selected={tab === "unread"}
              onClick={() => setTab("unread")}
            />
          </div>
          <Button variant="text" icon="done_all" disabled={unreadCount === 0} onClick={markAllRead}>
            Mark all read
          </Button>
        </div>

        <div className="notif-panel__body">
          {visible.length === 0 ? (
            <div className="notif-empty">
              <span className="notif-empty__art">
                <Icon name={tab === "unread" ? "done_all" : "notifications"} filled />
              </span>
              <p className="notif-empty__title">
                {tab === "unread" ? "Nothing new" : "You're all caught up"}
              </p>
              <p className="notif-empty__body">
                {tab === "unread"
                  ? "You've read everything. New updates will appear here."
                  : "Order updates and offers from shops near you will show up here."}
              </p>
            </div>
          ) : (
            <>
              <NotificationGroup label="New" items={fresh} onOpen={open} />
              <NotificationGroup label="Earlier" items={earlier} onOpen={open} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function NotificationGroup({
  label,
  items,
  onOpen,
}: {
  label: string;
  items: AppNotification[];
  onOpen: (item: AppNotification) => void;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-label={label}>
      <h3 className="notif-group__label">{label}</h3>
      <ul className="notif-list" role="list">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={item.to}
              className={clsx(
                "notif-item",
                `notif-item--${kindOf(item.icon)}`,
                !item.read && "notif-item--unread",
              )}
              onClick={() => onOpen(item)}
            >
              <span className="notif-item__icon">
                <Icon name={item.icon} filled />
              </span>
              <span className="notif-item__text">
                <span className="notif-item__title">
                  {item.title}
                  {!item.read && <span className="visually-hidden"> (unread)</span>}
                </span>
                <span className="notif-item__body">{item.body}</span>
                <span className="notif-item__time">{formatRelativeTime(item.at)}</span>
              </span>
              {!item.read && <span className="notif-item__dot" aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
