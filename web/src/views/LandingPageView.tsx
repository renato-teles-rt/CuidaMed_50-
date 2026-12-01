import { useState } from "react";
import logoCuidaMed from "../assets/logo-cuidamed.png";
import "./LandingPage.css";

interface LandingPageViewProps {
  onAcessarSistema: () => void;
}

type PaginaLanding = "INICIO" | "POLITICAS" | "LIDERANCAS";

export function LandingPageView({ onAcessarSistema }: LandingPageViewProps) {
  const [paginaAtiva, setPaginaAtiva] = useState<PaginaLanding>("INICIO");
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);

  function navegarPara(pagina: PaginaLanding) {
    setPaginaAtiva(pagina);
    setMenuMobileAberto(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="lp-root">
      {/* Barra superior com a logo */}
      <header className="lp-topbar">
        <div className="lp-container lp-navbar">
          <button
            type="button"
            className="lp-brand"
            onClick={() => navegarPara("INICIO")}
            aria-label="Página inicial do CuidaMed 50+"
          >
            <img src={logoCuidaMed} alt="CuidaMed 50+" />
            <span>CuidaMed 50+</span>
          </button>

          <nav className="lp-nav-links" aria-label="Menu principal">
            <button
              type="button"
              className={`lp-nav-btn ${paginaAtiva === "INICIO" ? "active" : ""}`}
              onClick={() => navegarPara("INICIO")}
            >
              Início
            </button>
            <button
              type="button"
              className={`lp-nav-btn ${paginaAtiva === "POLITICAS" ? "active" : ""}`}
              onClick={() => navegarPara("POLITICAS")}
            >
              Políticas
            </button>
            <button
              type="button"
              className={`lp-nav-btn ${paginaAtiva === "LIDERANCAS" ? "active" : ""}`}
              onClick={() => navegarPara("LIDERANCAS")}
            >
              Lideranças
            </button>
            <button
              type="button"
              className="lp-nav-cta"
              onClick={onAcessarSistema}
            >
              Entrar no Sistema →
            </button>
          </nav>

          <button
            type="button"
            className="lp-menu-toggle"
            aria-label="Abrir menu"
            aria-expanded={menuMobileAberto}
            onClick={() => setMenuMobileAberto(!menuMobileAberto)}
          >
            <i className="fa-solid fa-bars" />
          </button>
        </div>

        <div className={`lp-mobile-menu ${menuMobileAberto ? "open" : ""}`}>
          <div className="lp-container">
            <button type="button" onClick={() => navegarPara("INICIO")}>
              Início
            </button>
            <button type="button" onClick={() => navegarPara("POLITICAS")}>
              Políticas
            </button>
            <button type="button" onClick={() => navegarPara("LIDERANCAS")}>
              Lideranças
            </button>
            <button
              type="button"
              style={{ color: "#0f4c81", fontWeight: 700 }}
              onClick={onAcessarSistema}
            >
              Entrar no Sistema →
            </button>
          </div>
        </div>
      </header>

      {/* ABA 1: INÍCIO */}
      {paginaAtiva === "INICIO" && (
        <main>
          <section className="lp-hero">
            <div className="lp-container lp-hero-inner">
              <h1 className="lp-hero-title">
                <span className="lp-highlight">
                  Melhorando o Bem-estar do Próximo
                </span>
              </h1>
              <p className="lp-hero-desc">
                Uma iniciativa para promover o bem-estar, eficácia e
                participação entre familiares e cuidadores. Melhorando a vida do
                idoso.
              </p>
              <div className="lp-button-row">
                <button
                  type="button"
                  className="lp-btn lp-btn-primary"
                  onClick={onAcessarSistema}
                >
                  Acessar o CuidaMed 50+ →
                </button>
                <button
                  type="button"
                  className="lp-btn lp-btn-secondary"
                  onClick={() => navegarPara("POLITICAS")}
                >
                  Conhecer as Políticas
                </button>
                <button
                  type="button"
                  className="lp-btn lp-btn-secondary"
                  onClick={() => navegarPara("LIDERANCAS")}
                >
                  Nossos Líderes
                </button>
              </div>
            </div>
          </section>

          <section className="lp-section">
            <div className="lp-container">
              <div className="lp-section-header">
                <p className="lp-eyebrow">Nossa visão</p>
                <h2>Cuidado digno para cada pessoa idosa</h2>
                <div className="lp-section-line" />
                <p>
                  Nossa visão é promover o bem-estar e a qualidade de vida da
                  pessoa idosa, respeitando sua história, autonomia e
                  necessidades, com apoio próximo de familiares e cuidadores.
                </p>
              </div>

              <div className="lp-card-grid">
                <article className="lp-card blue">
                  <div className="lp-card-bg">
                    <i className="fa-solid fa-scale-balanced" />
                  </div>
                  <div className="lp-card-icon">
                    <i className="fa-solid fa-scale-balanced" />
                  </div>
                  <h3>Transparência</h3>
                  <p>
                    Acesso a dados públicos, processos abertos e tomada de
                    decisão mais clara.
                  </p>
                </article>

                <article className="lp-card green">
                  <div className="lp-card-bg">
                    <i className="fa-solid fa-seedling" />
                  </div>
                  <div className="lp-card-icon">
                    <i className="fa-solid fa-seedling" />
                  </div>
                  <h3>Sustentabilidade</h3>
                  <p>
                    Iniciativas que conectam desenvolvimento econômico com
                    cuidado ambiental.
                  </p>
                </article>

                <article className="lp-card orange">
                  <div className="lp-card-bg">
                    <i className="fa-solid fa-graduation-cap" />
                  </div>
                  <div className="lp-card-icon">
                    <i className="fa-solid fa-graduation-cap" />
                  </div>
                  <h3>Inclusão</h3>
                  <p>
                    Educação, oportunidade e atenção às comunidades em situação
                    de vulnerabilidade.
                  </p>
                </article>
              </div>
            </div>
          </section>

          <section className="lp-section lp-section-alt">
            <div className="lp-container">
              <div className="lp-section-header">
                <p className="lp-eyebrow">Como atuamos</p>
                <h2>Organização por pilares</h2>
                <div className="lp-section-line" />
              </div>

              <div className="lp-feature-list">
                <article className="lp-feature">
                  <div className="lp-step">01</div>
                  <div>
                    <h3>Diagnóstico social</h3>
                    <p>
                      Entendemos as necessidades reais da população por meio de
                      escuta ativa, pesquisa e diálogo com lideranças locais.
                    </p>
                  </div>
                </article>

                <article className="lp-feature">
                  <div className="lp-step">02</div>
                  <div>
                    <h3>Estratégia pública</h3>
                    <p>
                      Transformamos desafios em políticas práticas, priorizando
                      ações de impacto, eficiência e acompanhamento contínuo.
                    </p>
                  </div>
                </article>

                <article className="lp-feature">
                  <div className="lp-step">03</div>
                  <div>
                    <h3>Execução e acompanhamento</h3>
                    <p>
                      Medimos resultados, ajustamos ações e mantemos comunicação
                      transparente com a comunidade.
                    </p>
                  </div>
                </article>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ABA 2: POLÍTICAS */}
      {paginaAtiva === "POLITICAS" && (
        <main>
          <section className="lp-page-banner">
            <div className="lp-container">
              <p className="lp-eyebrow">Compromisso com o cuidado</p>
              <h1>Políticas de cuidado à pessoa idosa</h1>
              <p>
                Diretrizes para oferecer um cuidado respeitoso, seguro e
                acolhedor, valorizando a autonomia, a saúde e a qualidade de
                vida da pessoa idosa.
              </p>
            </div>
          </section>

          <section className="lp-section">
            <div className="lp-container lp-card-grid">
              <article className="lp-card blue">
                <div className="lp-card-bg">
                  <i className="fa-solid fa-heart" />
                </div>
                <div className="lp-card-icon">
                  <i className="fa-solid fa-heart" />
                </div>
                <h3>Dignidade e autonomia</h3>
                <p>
                  Tratamos cada pessoa com respeito, privacidade e escuta.
                  Incentivamos sua participação nas decisões do dia a dia e
                  respeitamos suas preferências e capacidades.
                </p>
              </article>

              <article className="lp-card green">
                <div className="lp-card-bg">
                  <i className="fa-solid fa-shield-heart" />
                </div>
                <div className="lp-card-icon">
                  <i className="fa-solid fa-shield-heart" />
                </div>
                <h3>Segurança e bem-estar</h3>
                <p>
                  Mantemos um ambiente limpo e seguro, apoiamos mobilidade,
                  alimentação e hidratação adequadas às necessidades individuais
                  e comunicamos mudanças de saúde aos responsáveis e
                  profissionais.
                </p>
              </article>

              <article className="lp-card orange">
                <div className="lp-card-bg">
                  <i className="fa-solid fa-people-group" />
                </div>
                <div className="lp-card-icon">
                  <i className="fa-solid fa-people-group" />
                </div>
                <h3>Parceria com família e cuidadores</h3>
                <p>
                  Mantemos diálogo respeitoso com familiares e cuidadores,
                  compartilhando informações importantes e alinhando a rotina de
                  cuidado, sempre protegendo a privacidade da pessoa idosa.
                </p>
              </article>
            </div>
          </section>

          <section className="lp-section lp-section-alt">
            <div className="lp-container">
              <div className="lp-section-header">
                <p className="lp-eyebrow">Rotina de cuidado</p>
                <h2>Como colocamos o compromisso em prática</h2>
                <div className="lp-section-line" />
              </div>

              <div className="lp-feature-list">
                <article className="lp-feature">
                  <div className="lp-step">01</div>
                  <div>
                    <h3>Conhecer a pessoa e suas necessidades</h3>
                    <p>
                      Conversamos com a pessoa idosa e, com sua autorização, com
                      familiares e cuidadores para compreender preferências,
                      rotina, necessidades de apoio e orientações da equipe de
                      saúde.
                    </p>
                  </div>
                </article>

                <article className="lp-feature">
                  <div className="lp-step">02</div>
                  <div>
                    <h3>Organizar um cuidado individualizado</h3>
                    <p>
                      Combinamos atividades diárias, prevenção de riscos e
                      formas de apoio conforme as necessidades da pessoa, sem
                      alterar medicamentos ou tratamentos sem orientação
                      profissional.
                    </p>
                  </div>
                </article>

                <article className="lp-feature">
                  <div className="lp-step">03</div>
                  <div>
                    <h3>Acompanhar e comunicar mudanças</h3>
                    <p>
                      Observamos mudanças no bem-estar, registramos informações
                      relevantes e avisamos familiares, cuidadores responsáveis
                      e profissionais de saúde quando necessário. Em
                      emergências, buscamos atendimento imediato.
                    </p>
                  </div>
                </article>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ABA 3: LIDERANÇAS */}
      {paginaAtiva === "LIDERANCAS" && (
        <main>
          <section className="lp-page-banner">
            <div className="lp-container">
              <p className="lp-eyebrow">Quem faz acontecer</p>
              <h1>Nossas Lideranças</h1>
              <p>
                Conheça as pessoas que fazem parte do Projeto MVP CuidaMed 50+ e
                do compromisso com o cuidado à pessoa idosa.
              </p>
            </div>
          </section>

          <section className="lp-section">
            <div className="lp-container lp-team-grid">
              <article className="lp-profile">
                <i
                  className="fa-solid fa-user-check lp-profile-icon blue"
                  aria-hidden="true"
                />
                <h3>Jason Lima</h3>
                <span className="lp-role blue">Matrícula: 16037741</span>
                <span className="lp-participant">
                  Participante do Projeto MVP • Catálogo e Estoque
                </span>
                <p className="lp-motto">
                  "Pequenas atitudes de cuidado podem transformar um dia
                  inteiro."
                </p>
              </article>

              <article className="lp-profile">
                <i
                  className="fa-solid fa-user-check lp-profile-icon green"
                  aria-hidden="true"
                />
                <h3>Renato Teles</h3>
                <span className="lp-role green">Matrícula: 4863629</span>
                <span className="lp-participant">
                  Participante do Projeto MVP • Autenticação, Vínculos e Web
                </span>
                <p className="lp-motto">
                  "Respeito e atenção fazem cada pessoa se sentir acolhida."
                </p>
              </article>

              <article className="lp-profile">
                <i
                  className="fa-solid fa-user-check lp-profile-icon orange"
                  aria-hidden="true"
                />
                <h3>João Vitor</h3>
                <span className="lp-role orange">Matrícula: 16037677</span>
                <span className="lp-participant">
                  Participante do Projeto MVP • Agendamentos e Alarmes
                </span>
                <p className="lp-motto">
                  "Com empatia e dedicação, construímos um cuidado melhor."
                </p>
              </article>

              <article className="lp-profile">
                <i
                  className="fa-solid fa-user-check lp-profile-icon blue"
                  aria-hidden="true"
                />
                <h3>Carlos Henrique</h3>
                <span className="lp-role blue">Matrícula: 16037733</span>
                <span className="lp-participant">
                  Participante do Projeto MVP • Histórico e Suporte
                </span>
                <p className="lp-motto">
                  "Cuidar juntos é promover mais dignidade e qualidade de vida."
                </p>
              </article>

              <article className="lp-profile">
                <i
                  className="fa-solid fa-user-check lp-profile-icon green"
                  aria-hidden="true"
                />
                <h3>Anderson Felipe</h3>
                <span className="lp-role green">Equipe CuidaMed 50+</span>
                <span className="lp-participant">
                  Participante do Projeto MVP • Pesquisa e IA
                </span>
                <p className="lp-motto">
                  "Informação clara e acessível garante mais segurança no uso de
                  medicamentos."
                </p>
              </article>
            </div>
          </section>
        </main>
      )}

      {/* Rodapé */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <span>
            <strong>CuidaMed 50+</strong> • Projeto MVP Silver Economy
          </span>
          <button
            type="button"
            className="lp-nav-cta"
            onClick={onAcessarSistema}
          >
            Acessar Plataforma →
          </button>
        </div>
      </footer>
    </div>
  );
}
