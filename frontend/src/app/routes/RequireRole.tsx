import { Navigate, Outlet } from "react-router-dom";
import { UserRole } from "@/features/auth/types";
import { useAuth } from "@/features/auth/useAuth";

export function RequireRole({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const fallback =
      user.role === "admin" || user.role === "reviewer"
        ? "/workspace"
        : "/portal";
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
}
