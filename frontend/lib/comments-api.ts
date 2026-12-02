// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// Backend: backend/src/controllers/comments.controller.ts (UML Comment)
import { request } from "./api";

export interface Comment {
  id: number;
  symbol: string;
  body: string;
  authorName: string;
  mine: boolean; // written by the logged-in user (show Edit / Delete)
  createdAt: string;
  updatedAt: string | null;
}

export const commentsApi = {
  getBySymbol: (symbol: string) =>
    request<Comment[]>(`/comments?symbol=${encodeURIComponent(symbol)}`),
  create: (symbol: string, body: string) =>
    request<Comment>("/comments", { symbol, body }),
  edit: (id: number, body: string) =>
    request<Comment>(`/comments/${id}`, { body }, "PATCH"),
  delete: (id: number) =>
    request<void>(`/comments/${id}`, undefined, "DELETE"),
};
