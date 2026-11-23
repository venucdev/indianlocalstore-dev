import clsx from "clsx";
import type { HTMLAttributes } from "react";

type CardVariant = "elevated" | "filled" | "outlined";

/** Class names for a card, for places where the card root is a link rather than a div. */
export function cardClassName(variant: CardVariant, interactive = false): string {
  return clsx("card", `card--${variant}`, interactive && "card--interactive");
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  interactive?: boolean;
}

export function Card({ variant = "elevated", interactive = false, className, ...rest }: CardProps) {
  return <div className={clsx(cardClassName(variant, interactive), className)} {...rest} />;
}
