import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RetailZero · Inline Commerce with Auth0",
  description:
    "Agentic commerce where authentication happens inline. Zero redirects, zero context loss, zero friction between discovery and checkout. Auth0 Native Passkeys and Passwordless run directly in the agent conversation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
