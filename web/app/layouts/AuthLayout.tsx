import { Link, Navigate, Outlet, useSearchParams } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { ThemeToggle } from "~/components/ui/ThemeToggle";
import { safeNext } from "~/features/auth/form-errors";
import { useAuth } from "~/features/auth/auth-context";

/** Frame for the sign-in screens. People who are already signed in are sent onwards. */
export default function AuthLayout() {
  const { status } = useAuth();
  const [params] = useSearchParams();

  if (status === "loading") return <LoadingScreen />;
  if (status === "authenticated") return <Navigate to={safeNext(params.get("next"))} replace />;

  return (
    <div className="auth-shell">
      <header className="auth-shell__bar">
        <Link to="/" className="auth-shell__brand" aria-label="IndianLocalStore home">
          <span className="brand-mark">
            <Icon name="storefront" filled />
          </span>
          <span className="auth-shell__name">IndianLocalStore</span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="auth-card">
        <Outlet />
      </main>
    </div>
  );
}
