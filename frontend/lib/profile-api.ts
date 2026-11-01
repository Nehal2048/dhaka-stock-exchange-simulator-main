// Feature 1: User Authentication and Profile Management (profile part) · Owner: Toha · Sprint 1
// Backend: backend/src/controllers/profile.controller.ts
import { request, type User } from "./api";

export const profileApi = {
  update: (changes: { name?: string; phone?: string }) =>
    request<User>("/profile", changes, "PATCH"),
};
