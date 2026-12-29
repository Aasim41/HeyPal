import type { Metadata, Viewport } from "next";
import { Toaster } from 'react-hot-toast';

import "./globals.css";
import { GlobalBackHandler } from "@/components/GlobalBackHandler";
import { KoraNotificationBootstrap } from "@/components/KoraNotificationBootstrap";
import { HeyPalAutoExpenseSync } from "@/components/HeyPalAutoExpenseSync";
import { KoraFocusProvider } from "@/components/KoraFocusProvider";
import { BiometricLockGate } from "@/components/BiometricLockGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";

export const metadata: Metadata = {
  title: "HeyPal — Daily Life Companion",
  description: "Simple on-device companion for money, health, focus, tasks, reminders, and journaling.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/heypal-logo.svg", type: "image/svg+xml" },
      { url: "/icon-192x192.png", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: "/icon-512x512.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HeyPal",
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF6F1",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="bg-[#FAF6F1] overflow-x-hidden">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="preload"
          as="style"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..800&family=Space+Grotesk:wght@400..700&display=swap"
        />
        <noscript>
          <link
            href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..800&family=Space+Grotesk:wght@400..700&display=swap"
            rel="stylesheet"
          />
        </noscript>
      </head>
      <body className="antialiased bg-[#FAF6F1] text-[#3F2C21] min-h-screen overflow-x-hidden w-full">
        <GlobalBackHandler />
        <KoraNotificationBootstrap />
        <HeyPalAutoExpenseSync />
        <KoraFocusProvider>
          <BiometricLockGate>
            <main className="w-full max-w-md mx-auto min-h-screen relative bg-[#FAF6F1] overflow-x-hidden shadow-[0_0_60px_rgba(122,84,59,0.08)]">
              <ErrorBoundary>{children}</ErrorBoundary>
            </main>
          </BiometricLockGate>
        </KoraFocusProvider>
        <Toaster 
          position="top-center"
          toastOptions={{
            style: {
              background: '#FFFFFF',
              color: '#2E1F18',
              border: '1px solid #E5D7C8',
              boxShadow: '0 8px 24px rgba(62,39,35,0.12)',
              fontWeight: 600,
              fontSize: '12px',
            }
          }}
        />
      </body>
    </html>
  );
}
