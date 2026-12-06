import type { Metadata } from "next";
import "./globals.css";

// Controls what appears in the browser tab and search previews
export const metadata: Metadata = {
  title: "Talk Like Elon 🚀",
  description: "Fine-tuned Small LLM UI — Alexandria University AI Platforms",
};

// Every page in your app gets passed into this layout as { children }
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}