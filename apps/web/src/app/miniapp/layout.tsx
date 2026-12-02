import type { Metadata, Viewport } from "next";
import { TelegramMiniAppInit } from "./telegram-init";

export const metadata: Metadata = {
  title: "Мои мастер-классы",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#211d19" },
  ],
};

export default function MiniAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <TelegramMiniAppInit />
      {children}
    </>
  );
}
