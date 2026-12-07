import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  ClipboardList,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  Users,
} from "lucide-react";
import { useAuth } from "@/features/auth/useAuth";
import { apiRequest } from "@/shared/lib/api";

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  relatedSubmissionId?: string | null;
  relatedTemplateId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export function Navbar() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [openBell, setOpenBell] = useState(false);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>("/api/notifications");
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user, pathname]);

  const markAllRead = async () => {
    await apiRequest("/api/notifications/read-all", { method: "PATCH" });
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (!user) return null;

  const isStaff = user.role === "admin" || user.role === "reviewer";

  return (
    <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            to={isStaff ? "/workspace" : "/portal"}
            className="flex items-center gap-2 font-bold text-slate-900 text-lg"
          >
            <span className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </span>
            <span>DocuFlow</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
            {isStaff ? (
              <>
                <Link
                  to="/workspace"
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                    pathname === "/workspace"
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <Link
                  to="/workspace/submissions"
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                    pathname.startsWith("/workspace/submissions")
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  Approval Queue
                </Link>
                <Link
                  to="/workspace/templates"
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                    pathname.startsWith("/workspace/templates")
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  Templates &amp; AI Drafts
                </Link>
                {user.role === "admin" && (
                  <Link
                    to="/workspace/users"
                    className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                      pathname.startsWith("/workspace/users")
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Users
                  </Link>
                )}
              </>
            ) : (
              <Link
                to="/portal"
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                  pathname.startsWith("/portal")
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <FileText className="w-4 h-4" />
                Signer Portal
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenBell((v) => !v)}
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {openBell && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-40">
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      No notifications yet.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n._id}
                        className={`p-3 text-xs ${
                          n.isRead ? "bg-white" : "bg-indigo-50/50"
                        }`}
                      >
                        <p className="font-semibold text-slate-800">{n.title}</p>
                        <p className="text-slate-600 mt-0.5">{n.message}</p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="hidden sm:flex flex-col items-end text-xs">
            <span className="font-semibold text-slate-800">{user.name}</span>
            <span className="uppercase tracking-wider text-[10px] font-bold text-indigo-600">
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
