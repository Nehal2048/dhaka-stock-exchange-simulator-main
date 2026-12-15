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
  known: boolean; // false: the app doesn't track it yet; it's added from DSE on confirm
}

export interface PortfolioImport {
  id: number;
  fileName: string;
  status: "review" | "confirmed" | "cancelled";
  cashBalance: number | null;
  uploadedAt: string;
  confirmedAt: string | null;
  holdings: ImportedHolding[];
  // Only right after upload:
  broker?: string | null;
  asOf?: string | null;
  warnings?: string[];
}

export interface ImportStatus {
  eligible: boolean;
  reason: string | null;
  current: PortfolioImport | null;
}

export interface ReviewedRow {
  symbol: string;
  quantity: number;
  averageCost: number;
}

// The statement formats the backend accepts.
export const STATEMENT_ACCEPT =
  "application/pdf,image/png,image/jpeg,image/webp,image/gif";
export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024;

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export const portfolioImportApi = {
  status: () => request<ImportStatus>("/portfolio/import"),
  // The file goes as a form upload (multipart), so this can't use the JSON helper.
  upload: async (file: File): Promise<PortfolioImport> => {
    const form = new FormData();
    form.append("file", file);
    const accessToken = token.get();
    let response: Response;
    try {
      response = await fetch(`${API_URL}/portfolio/import`, {
        method: "POST",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        body: form,
      });
    } catch {
      throw new ApiError("Cannot reach the server. Is the backend running?", 0);
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(data?.message)
        ? data.message.join(". ")
        : (data?.message ?? "Upload failed");
      throw new ApiError(message, response.status);
    }
    return data as PortfolioImport;
  },
  // No file: an empty review table to type the holdings in.
  startManual: () => request<PortfolioImport>("/portfolio/import/manual", {}),
  get: (id: number) => request<PortfolioImport>(`/portfolio/import/${id}`),
  update: (
    id: number,
    changes: { cashBalance: number | null; holdings: ReviewedRow[] },
  ) => request<PortfolioImport>(`/portfolio/import/${id}`, changes, "PUT"),
  confirm: (id: number) =>
    request<PortfolioImport>(`/portfolio/import/${id}/confirm`, {}),
  cancel: (id: number) =>
    request<void>(`/portfolio/import/${id}`, undefined, "DELETE"),
};
