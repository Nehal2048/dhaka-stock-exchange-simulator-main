import type { Metadata } from "next";
import { GuestRoute } from "./components/guest-route";
import { HeritageLanding } from "./heritage-landing";

export const metadata: Metadata = {
  title: "DSE Simulator · Practice virtual trading",
  description: "Learn how the Dhaka Stock Exchange works with virtual money.",
};

export default function Home() {
  return <GuestRoute><HeritageLanding /></GuestRoute>;
}
