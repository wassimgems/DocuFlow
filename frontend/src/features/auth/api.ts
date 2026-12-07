import { apiRequest } from "@/shared/lib/api";
import { AuthResponse, User } from "./types";

export const authApi = {
  me: () => apiRequest<{ user: User }>("/api/auth/me"),
  login: (email: string, password: string) =>
    apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (
    name: string,
    email: string,
    password: string,
    organization = ""
  ) =>
    apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, organization }),
    }),
};
