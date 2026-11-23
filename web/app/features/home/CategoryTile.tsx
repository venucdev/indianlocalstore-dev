import clsx from "clsx";

import { Icon } from "~/components/ui/Icon";
import { toneClassName, type Tone } from "~/lib/tone";

interface CategoryTileProps {
  name: string;
  icon: string;
  tone: Tone;
  selected: boolean;
  onToggle: () => void;
}

export function CategoryTile({ name, icon, tone, selected, onToggle }: CategoryTileProps) {
  return (
    <button
      type="button"
      className={clsx("category-tile", toneClassName(tone))}
      aria-pressed={selected}
      onClick={onToggle}
    >
      <span className="category-tile__icon">
        <Icon name={icon} filled={selected} />
      </span>
      <span className="category-tile__label">{name}</span>
    </button>
  );
}
