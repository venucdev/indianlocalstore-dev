import type { ReactNode } from "react";
import { useNavigate } from "react-router";

import { IconButton } from "./IconButton";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Where the back arrow goes when there is no history to return to. */
  fallbackTo?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, fallbackTo = "/", actions }: PageHeaderProps) {
  const navigate = useNavigate();

  function handleBack() {
    // history.state.idx is 0 on the first page of a session, where "back" would leave the app.
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }

  return (
    <div className="page-header">
      <IconButton icon="arrow_back" label="Go back" onClick={handleBack} />
      <div className="page-header__text">
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  );
}
