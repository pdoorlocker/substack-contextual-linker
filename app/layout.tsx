import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Substack Linker | AI-Powered Contextual Linking',
  description: 'Programmatically insert natural, context-aware links to your other Substack articles.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable}`}>
      <body className="font-sans antialiased bg-[#f5f5f5] text-slate-900" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
