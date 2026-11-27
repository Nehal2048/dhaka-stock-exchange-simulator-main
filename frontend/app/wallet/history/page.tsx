import { WalletView } from "../wallet-view";
export const metadata = { title: "Cash history · DSE Simulator" };
export default function WalletHistoryPage() {
  return <WalletView historyOnly />;
}
