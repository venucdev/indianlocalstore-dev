import clsx from "clsx";
import { Link } from "react-router";

import { Icon } from "~/components/ui/Icon";
import type { SamplePromo } from "~/features/shops/sample-data";
import { toneClassName } from "~/lib/tone";

export function PromoBanner({ promo }: { promo: SamplePromo }) {
  return (
    <Link to={promo.to} className={clsx("promo-banner", toneClassName(promo.tone))}>
      <span className="promo-banner__art">
        <Icon name={promo.icon} filled />
      </span>
      <div>
        <h3 className="promo-banner__title">{promo.title}</h3>
        <p className="promo-banner__body">{promo.body}</p>
      </div>
      <span className="promo-banner__cta">
        {promo.cta}
        <Icon name="arrow_forward" />
      </span>
    </Link>
  );
}
