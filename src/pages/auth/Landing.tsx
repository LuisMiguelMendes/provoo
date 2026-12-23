import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/auth'

const FEATURES = [
  { icon: '◈', title: 'Vitrine com a sua identidade', text: 'Personalize cores, fontes, capa e logo para combinar com a sua marca.' },
  { icon: '↗', title: 'Catálogo e pedidos', text: 'Mostre seus produtos e receba os pedidos pelo WhatsApp.' },
  { icon: '◇', title: 'Gestão sem complicação', text: 'Atualize produtos, cupons e avisos direto pelo painel.' },
]

export default function Landing() {
  const { session, isSuper } = useAuth()
  const destination = isSuper ? '/admin' : '/painel'
  return (
    <main className="landing-page">
      <div className="landing-shell">
        <section className="landing-hero">
          <img className="landing-brand-logo" src="/provoo_logo_branco.svg" alt="Provoo" />
          <h1>Sua loja online.<br />Do seu jeito.</h1>
          <p className="landing-copy">Uma vitrine digital para sua marca, com catálogo, pedidos pelo WhatsApp e personalização simples de manter.</p>
          <Link className="landing-cta" to={session ? destination : '/login'}>{session ? 'Abrir meu painel' : 'Começar agora'} <span aria-hidden="true">↗</span></Link>
        </section>
        <section className="landing-features" aria-label="Recursos da plataforma">
          {FEATURES.map((feature) => <article className="landing-feature" key={feature.title}>
            <span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span>
            <div><h2>{feature.title}</h2><p>{feature.text}</p></div>
          </article>)}
        </section>
        <footer className="landing-footer"><span>Feito para simplificar o dia a dia da sua loja.</span><Link to={session ? destination : '/login'}>{session ? 'Ir para o painel' : 'Entrar na plataforma'}</Link></footer>
      </div>
    </main>
  )
}
