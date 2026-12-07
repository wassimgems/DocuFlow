"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { User, UserRole } from "@/lib/types";

export default function WorkspaceUsersPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("reviewer");
  const [organization, setOrganization] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/");
    if (!loading && user && user.role !== "admin") router.replace("/workspace");
  }, [loading, user, router]);

  const loadUsers = async () => {
    try {
      const res = await apiRequest<{ users: User[] }>("/api/auth/users");
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    }
  };

  useEffect(() => {
    if (user?.role === "admin") loadUsers();
  }, [user]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/auth/users", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role, organization }),
      });
      setName("");
      setEmail("");
      setPassword("");
      setOrganization("");
      setFeedback("Workspace user created successfully.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  const toggleActive = async (target: User) => {
    const id = target._id || target.id;
    await apiRequest(`/api/auth/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !target.isActive }),
    });
    await loadUsers();
  };

  if (loading || !user || user.role !== "admin") return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Workspace User &amp; Role Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create reviewer, admin, or signer accounts and manage account active
            states.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {feedback}
          </div>
        )}

        <form
          onSubmit={handleCreateUser}
          className="bg-white rounded-xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
        >
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="reviewer">Reviewer</option>
              <option value="admin">Admin</option>
              <option value="signer">Signer</option>
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Organization
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <button
            type="submit"
            className="sm:col-span-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Create User
          </button>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
          {users.map((u) => {
            const uid = u._id || u.id;
            return (
              <div
                key={uid}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {u.name}{" "}
                    <span className="ml-2 uppercase px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {u.role}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {u.email} {u.organization ? `• ${u.organization}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleActive(u)}
                  className={`px-3 py-1.5 rounded-lg font-semibold border ${
                    u.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {u.isActive ? "Active (Click to Deactivate)" : "Deactivated"}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
