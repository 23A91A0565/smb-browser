import { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "SMB Browser",
  description: "Streaming SMB network drive browser",
};

export default function RootLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
