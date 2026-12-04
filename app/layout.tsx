import type { Metadata } from "next";
import "./ui/reset.css";
import "./ui/globals.css";
import "./ui/style.css";
import { NotificationProvider } from "./lib/NotificationContext";
import { QueueProvider } from "./lib/QueueContext";
import Toast from "./ui/Toast";
import Footer from "./ui/Footer";
import { displayFont, uiFont } from "./ui/fonts";

export const metadata: Metadata = {
  title: "SmartQueue",
  description: "COSC 4353 Group 1 Project",
};

// Runs before paint so a saved light theme never flashes the dark backdrop.
const themeScript = `try{var t=localStorage.getItem("sq-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${uiFont.variable}`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preload" as="image" href="/backdrops/dark-background.jpg" />
      </head>
      <body>
        <div id="app-root">
          <div className="app-root__content">
            <NotificationProvider>
              <QueueProvider>{children}</QueueProvider>
              <Toast />
            </NotificationProvider>
          </div>
          <Footer />
        </div>
      </body>
    </html>
  );
}