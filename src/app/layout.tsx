import type { Metadata, Viewport } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import './globals.css';
import { CartProvider } from '@/context/CartContext';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' });

export const metadata: Metadata = {
  title: 'Arabian Perfumes ARG | Perfumes Árabes, Minis & Decants',
  description:
    'Descubrí fragancias intensas, elegantes y duraderas. Perfumes árabes originales, mini perfumes y decants de 5ml y 10ml en Argentina.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Arabian Perfumes ARG',
  },
};

export const viewport: Viewport = {
  themeColor: '#070709',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${inter.variable} ${playfair.variable}`}>
      <body className="min-h-screen bg-obsidian-950 text-zinc-100 font-sans">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}

