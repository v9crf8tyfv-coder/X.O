import type { Metadata } from 'next';
import { Pixelify_Sans, Sora } from 'next/font/google';
import './globals.css';
import NightNotice from './NightNotice';
import UiDialogHost from '@/components/UiDialogHost';

const sora = Sora({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sora',
  display: 'swap',
});

const mcFont = Pixelify_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mc',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'X.O · Panel EmeriaMC',
  description: 'Panel de gestion staff EmeriaMC',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-theme="dark" className={`${sora.variable} ${mcFont.variable}`}>
      <body>
        {children}
        <NightNotice />
        <UiDialogHost />
      </body>
    </html>
  );
}
