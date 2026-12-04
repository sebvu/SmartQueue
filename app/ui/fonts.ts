import localFont from "next/font/local";

// The display face is reserved for headings and the wordmark.
export const displayFont = localFont({
  src: "../fonts/Arvo-Bold.woff2",
  variable: "--font-display",
  weight: "700",
  display: "swap",
});

// Everything else uses the compact mono face.
export const uiFont = localFont({
  src: "../fonts/MartianMono-SemiExpandedRegular.woff2",
  variable: "--font-ui",
  weight: "400",
  display: "swap",
});