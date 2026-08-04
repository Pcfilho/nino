import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="home-shell">
      <section className="hero-card">
        <p className="eyebrow">Nino para iPhone</p>
        <h1>O cuidado do seu pet, sempre por perto.</h1>
        <p className="lead">
          Esta é a central pública de informações legais do Nino. Consulte como os dados são
          tratados ou abra o contrato padrão aplicável ao app.
        </p>
        <div className="action-row">
          <Link className="primary-link" href="/legal/privacidade">
            Ver Política de Privacidade
          </Link>
          <Link className="secondary-link" href="/legal/assinatura">
            Ver EULA da Apple
          </Link>
        </div>
      </section>
    </main>
  );
}
