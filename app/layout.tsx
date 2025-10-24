import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Image Editor',
  description: 'Fast, in-browser image editor built with Next.js',
  metadataBase: new URL('https://agentic-4c33c3aa.vercel.app')
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
