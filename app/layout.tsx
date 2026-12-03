import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./ui/reset.css";
import "./ui/globals.css";
import "./ui/blocks.css";
import "./ui/style.css";
import { NotificationProvider } from "./lib/NotificationContext";
import { QueueProvider } from "./lib/QueueContext";
import AppShell from "./ui/AppShell";
import { SessionProvider } from "./ui/SessionProvider";
import Toast from "./ui/Toast";

const inter = Inter({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SmartQueue",
  description: "COSC 4353 Group 1 Project",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.className}`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");var d=window.matchMedia("(prefers-color-scheme: dark)").matches;if(t==="light"||(!t&&!d)){document.documentElement.removeAttribute("data-theme")}else{document.documentElement.dataset.theme="dark"}}catch(e){}})();`,
          }}
        />
      </head>
      <body data-new-gr-c-s-check-loaded="8.937.0" data-gr-ext-installed="">
        <SessionProvider>
          <NotificationProvider>
            <QueueProvider>
              <AppShell>{children}</AppShell>
            </QueueProvider>
            <Toast />
          </NotificationProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
