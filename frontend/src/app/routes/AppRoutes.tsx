import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { SignerPortalPage } from "@/features/submissions/pages/SignerPortalPage";
import { SubmissionDetailPage } from "@/features/submissions/pages/SubmissionDetailPage";
import { AllSubmissionsPage } from "@/features/workspace/pages/AllSubmissionsPage";
import { DashboardPage } from "@/features/workspace/pages/DashboardPage";
import { ReviewSubmissionPage } from "@/features/workspace/pages/ReviewSubmissionPage";
import { TemplatesPage } from "@/features/workspace/pages/TemplatesPage";
import { UsersPage } from "@/features/workspace/pages/UsersPage";
import { AdminLayout } from "@/layouts/AdminLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
import { UserLayout } from "@/layouts/UserLayout";
import { RequireAuth } from "./RequireAuth";
import { RequireRole } from "./RequireRole";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<UserLayout />}>
          <Route path="/portal" element={<SignerPortalPage />} />
          <Route path="/portal/submissions/:id" element={<SubmissionDetailPage />} />
        </Route>

        <Route element={<RequireRole allowedRoles={["admin", "reviewer"]} />}>
          <Route element={<AdminLayout />}>
            <Route path="/workspace" element={<DashboardPage />} />
            <Route path="/workspace/submissions" element={<AllSubmissionsPage />} />
            <Route
              path="/workspace/submissions/:id"
              element={<ReviewSubmissionPage />}
            />
            <Route path="/workspace/templates" element={<TemplatesPage />} />
          </Route>
        </Route>

        <Route element={<RequireRole allowedRoles={["admin"]} />}>
          <Route element={<AdminLayout />}>
            <Route path="/workspace/users" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
