import { Navigate, Outlet, useLocation } from "react-router";

import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { useAuth } from "~/features/auth/auth-context";

/** Pages inside this layout need a signed-in user; anyone else is sent to sign in and back. */
export default function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (status === "anonymous") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}
