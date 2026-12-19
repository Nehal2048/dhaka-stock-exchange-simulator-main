import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { AdminView } from "./admin-view";

export const metadata: Metadata = { title: "Admin dashboard · DSE Simulator" };

export default function AdminDashboardPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <AdminView />
    </div>
  );
}
