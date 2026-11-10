import { Inter, Cormorant_Garamond } from "next/font/google";

// Scoped to account screens; operational text remains separate from editorial headings.
export const accountInter = Inter({
  subsets: ["latin"],
  variable: "--font-account-ui",
  display: "swap",
});
export const accountEditorial = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-account-editorial",
  display: "swap",
});
