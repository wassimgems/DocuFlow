import { Outlet } from "react-router-dom";
import { Navbar } from "@/shared/components/Navbar";

export function AdminLayout() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <Outlet />
      </main>
    </div>
  );
}
