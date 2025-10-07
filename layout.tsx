
import React from 'react';
import type { Metadata } from "next";
import { Poppins, Nunito } from 'next/font/google';
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toaster";
import { MainHeader } from "@/components/layout/main-header";
import { Analytics } from '@/components/analytics';
import Script from 'next/script';
// Image import is not used here, can be removed if not needed for other parts of head
// import Image from 'next/image';

// Google Fonts are instantiated
const poppins = Poppins({
  variable: '--font-poppins',
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

const nunito = Nunito({
  variable: '--font-nunito',
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: "Litzee AI",
  description: "Your personalized AI assistant",
  icons: {
    icon: '/images/Litzee logo.png',
    apple: [
        { url: '/images/Litzee logo.png', sizes: '180x180' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
         <Script id="theme-initializer" strategy="beforeInteractive">
           {`
            (function() {
              try {
                const theme = localStorage.getItem('theme');
                if (theme) {
                  document.documentElement.classList.toggle('dark', theme === 'dark');
                } else {
                  // Default to dark if no preference or system preference isn't light
                  if (!window.matchMedia || !window.matchMedia('(prefers-color-scheme: light)').matches) {
                     document.documentElement.classList.add('dark');
                  }
                }
              } catch (_) {}
            })();
          `}
         </Script>
         <link rel="icon" href="/images/Litzee logo.png" />
      </head>
      <body className={cn(
        'antialiased font-poppins min-h-screen flex flex-col bg-background text-foreground',
        poppins.variable,
        nunito.variable
      )}
      >
        <Analytics />
        <MainHeader />
        <main className="flex-1 flex flex-col">
            {children}
        </main>
        <Toaster />
      </body>
    </html>
  );
}
