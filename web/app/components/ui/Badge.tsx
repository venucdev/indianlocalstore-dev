import clsx from "clsx";

interface BadgeProps {
  count?: number;
  className?: string;
}

/** Shows a number (capped at 99+) or, without a count, a small dot. */
export function Badge({ count, className }: BadgeProps) {
  if (count === undefined) {
    return <span className={clsx("badge badge--dot", className)} aria-hidden="true" />;
  }
  if (count <= 0) {
    return null;
  }
  return (
    <span className={clsx("badge", className)} aria-hidden="true">
      {count > 99 ? "99+" : count}
    </span>
  );
}
