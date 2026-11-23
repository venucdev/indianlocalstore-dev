import clsx from "clsx";
import type { CSSProperties } from "react";

interface SkeletonProps {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  circle?: boolean;
  className?: string;
}

export function Skeleton({ width = "100%", height = 16, circle = false, className }: SkeletonProps) {
  return (
    <span
      className={clsx("skeleton", circle && "skeleton--circle", className)}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}
