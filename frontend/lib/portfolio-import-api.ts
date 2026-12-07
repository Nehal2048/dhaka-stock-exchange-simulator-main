// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
// Backend: backend/src/controllers/portfolio-import.controller.ts
// (UML PortfolioImport *-- ImportedHolding)
import { ApiError, request, token } from "./api";

export interface ImportedHolding {
  id: number;
  symbol: string;
  name: string | null;
  quantity: number;
  averageCost: number;
  totalCost: number;
  known: boolean; // false when the code isn't a listed company in the app
}

export interface PortfolioImport {
  id: number;
  fileName: string;
  status: "review" | "confirmed" | "cancelled";
  cashBalance: number | null;
  uploadedAt: string;
  confirmedAt: string | null;
  holdings: ImportedHolding[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export const portfolioImportApi = {
  // The PDF goes as a file upload (multipart form), so this can't use the JSON helper.
  upload: async (file: File): Promise<PortfolioImport> => {
    const form = new FormData();
    form.append("file", file);
    const accessToken = token.get();
    const response = await fetch(`${API_URL}/portfolio/import`, {
      method: "POST",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: form,
    }).catch(() => {
      throw new ApiError("Cannot reach the server. Is the backend running?", 0);
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(data?.message ?? "Upload failed", response.status);
    return data as PortfolioImport;
  },
  get: (id: number) => request<PortfolioImport>(`/portfolio/import/${id}`),
  update: (
    id: number,
    changes: {
      cashBalance: number | null;
      holdings: { symbol: string; quantity: number; averageCost: number }[];
    },
  ) => request<PortfolioImport>(`/portfolio/import/${id}`, changes, "PUT"),
  confirm: (id: number) =>
    request<PortfolioImport>(`/portfolio/import/${id}/confirm`, {}),
  cancel: (id: number) =>
    request<void>(`/portfolio/import/${id}`, undefined, "DELETE"),
};
