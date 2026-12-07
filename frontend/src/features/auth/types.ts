export type UserRole = "admin" | "reviewer" | "signer";

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  organization?: string;
  isActive?: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}
