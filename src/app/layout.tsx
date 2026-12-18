import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#123B30',
};

export const metadata: Metadata = {
  title: 'NATIVA — Inteligência Bioeconômica & Simulador de Portfólios Florestais',
  description:
    'Simule o futuro econômico de uma floresta antes de plantar a primeira muda. Inteligência biológica, climática, financeira e comercial para restauração produtiva no Cerrado e na Amazônia.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Newsreader:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#F5F3EB] text-[#242E2B] antialiased selection:bg-[#DCE9DC] selection:text-[#123B30]">
        {children}
      </body>
    </html>
  );
}
