import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { DeviceFrame } from "@/components/shell/DeviceFrame";

export const metadata: Metadata = {
  title: { default: "GATEWAY", template: "%s · GATEWAY" },
  description: "Calm, intelligent airport navigation — from the terminal door to your gate.",
  applicationName: "GATEWAY",
  appleWebApp: { capable: true, title: "GATEWAY", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh overflow-hidden">
        <DeviceFrame>
          <ToastProvider>{children}</ToastProvider>
        </DeviceFrame>
      </body>
    </html>
  );
}
