// Feature 3: Listed Companies Directory · Owner: Tahmid
import type { Metadata } from "next";
import { MarketDashboard } from "./companies-directory";

export const metadata: Metadata = { title: "Companies · DSE Simulator" };

export default function CompaniesPage() {
  return <MarketDashboard />;
}
