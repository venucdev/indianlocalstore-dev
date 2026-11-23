import clsx from "clsx";

interface IconProps {
  name: string;
  filled?: boolean;
  className?: string;
}

/**
 * Renders a Material Symbol. Every name used here must also be listed in the
 * icon_names query of the font link in root.tsx, or it will show as plain text.
 */
export function Icon({ name, filled = false, className }: IconProps) {
  return (
    <span
      className={clsx("material-symbols-rounded", filled && "icon--filled", className)}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
