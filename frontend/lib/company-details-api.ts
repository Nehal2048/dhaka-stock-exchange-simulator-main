// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair · Sprint 1
// Backend: backend/src/controllers/company-details.controller.ts
import { request } from "./api";

export const companyDetailsApi = {
  getCompany: (symbol: string) => request<unknown>(`/companies/${symbol}`),
  getHistory: (symbol: string, days = 365) =>
    request<unknown[]>(`/companies/${symbol}/history?days=${days}`),
};
