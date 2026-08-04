import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Nino',
    template: '%s · Nino',
  },
  description: 'Informações legais do Nino, o companheiro digital do seu pet.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="site-header">
          <Link className="brand" href="/" aria-label="Nino, página inicial">
            <span aria-hidden="true">🐾</span>
            Nino
          </Link>
          <nav aria-label="Navegação legal">
            <Link href="/legal/privacidade">Privacidade</Link>
            <Link href="/legal/assinatura">EULA</Link>
          </nav>
        </header>
        {children}
        <footer className="site-footer">
          <span>Nino · cuidado que acompanha</span>
          <Link href="/legal/privacidade">Política de Privacidade</Link>
        </footer>
      </body>
    </html>
  );
}
