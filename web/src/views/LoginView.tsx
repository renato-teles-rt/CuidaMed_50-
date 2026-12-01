import { useEffect, useRef, useState } from "react";
import logoCuidaMed from "../assets/logo-cuidamed.png";
import type { TipoPerfil } from "../models/Usuario";

const GOOGLE_CLIENT_ID =
  "889196260347-s3j3o28mi0atsb01tqdsj4v4m23hlcrj.apps.googleusercontent.com";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              width?: number | string;
              locale?: string;
            },
          ) => void;
        };
      };
    };
  }
}

interface LoginViewProps {
  carregando: boolean;
  erro: string | null;
  onEntrarComGoogleToken: (
    idToken: string,
    tipoPerfil: TipoPerfil,
  ) => Promise<void>;
  onEntrarComEmailCadastrado: (email: string) => Promise<void>;
}

export function LoginView({
  carregando,
  erro,
  onEntrarComGoogleToken,
  onEntrarComEmailCadastrado,
}: LoginViewProps) {
  const [modoEmailCadastrado, setModoEmailCadastrado] = useState(false);
  const [email, setEmail] = useState("");
  const [tipoPerfil, setTipoPerfil] = useState<TipoPerfil>("PACIENTE");
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [googleSdkPronto, setGoogleSdkPronto] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const tipoPerfilRef = useRef<TipoPerfil>(tipoPerfil);
  tipoPerfilRef.current = tipoPerfil;

  const callbackRef = useRef(onEntrarComGoogleToken);
  callbackRef.current = onEntrarComGoogleToken;

  useEffect(() => {
    if (modoEmailCadastrado) return;

    let tentativas = 0;
    const inicializarGoogle = () => {
      const gis = window.google?.accounts?.id;
      if (!gis || !googleBtnRef.current) {
        if (tentativas < 25) {
          tentativas += 1;
          window.setTimeout(inicializarGoogle, 200);
        }
        return;
      }

      gis.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response.credential) {
            setErroValidacao(
              "Não foi possível obter a credencial da conta Google.",
            );
            return;
          }
          setErroValidacao(null);
          await callbackRef.current(response.credential, tipoPerfilRef.current);
        },
      });

      googleBtnRef.current.innerHTML = "";
      gis.renderButton(googleBtnRef.current, {
        theme: "filled_blue",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: 380,
        locale: "pt-BR",
      });
      setGoogleSdkPronto(true);
    };

    inicializarGoogle();
  }, [modoEmailCadastrado]);

  async function handleSubmitEmail(e: React.FormEvent) {
    e.preventDefault();
    setErroValidacao(null);

    const emailLimpo = email.trim().toLowerCase();
    const regexEmail = /^(?=.*[a-z])[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

    if (!regexEmail.test(emailLimpo)) {
      setErroValidacao(
        "Digite um e-mail válido contendo letras (ex: nome@gmail.com).",
      );
      return;
    }

    await onEntrarComEmailCadastrado(emailLimpo);
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        flexWrap: "wrap",
        backgroundColor: "#ffffff",
      }}
    >
      {/* Lado Esquerdo: Área institucional */}
      <section
        aria-label="Identidade visual CuidaMed"
        style={{
          flex: "1 1 560px",
          minHeight: "340px",
          backgroundColor: "#021330",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 32px",
          boxSizing: "border-box",
          position: "relative",
        }}
      >
        <img
          src={logoCuidaMed}
          alt="CuidaMed - Gerenciador de medicamentos"
          style={{
            width: "100%",
            maxWidth: "560px",
            height: "auto",
            display: "block",
            objectFit: "contain",
          }}
        />

        <p
          style={{
            marginTop: "20px",
            color: "#cbd5e1",
            fontSize: "16px",
            textAlign: "center",
            maxWidth: "460px",
            lineHeight: 1.5,
          }}
        >
          Acompanhamento diário de medicamentos, horários e cuidados em família
          com simplicidade e segurança.
        </p>
      </section>

      {/* Lado Direito: Painel de acesso */}
      <aside
        style={{
          flex: "0 1 460px",
          width: "100%",
          minHeight: "100vh",
          backgroundColor: "#ffffff",
          borderLeft: "1px solid #e2e8f0",
          padding: "40px 36px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "24px",
        }}
      >
        <div>
          <div style={{ marginBottom: "20px" }}>
            <h1
              style={{
                margin: "0 0 6px",
                fontSize: "24px",
                fontWeight: 700,
                color: "#0f4c81",
              }}
            >
              {modoEmailCadastrado ? "Acessar sua conta" : "Boas-vindas"}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: "14px",
                color: "#475569",
                lineHeight: 1.5,
              }}
            >
              {modoEmailCadastrado
                ? "Informe o endereço de e-mail já cadastrado para entrar."
                : "Escolha seu perfil e entre com sua conta Google."}
            </p>
          </div>

          <div
            style={{
              backgroundColor: "#f1f5f9",
              borderRadius: "8px",
              padding: "12px 14px",
              marginBottom: "20px",
              fontSize: "13px",
              color: "#0f4c81",
              display: "flex",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <span style={{ fontSize: "18px" }}>ℹ️</span>
            <span>
              {modoEmailCadastrado
                ? "Seus remédios e horários salvos permanecem disponíveis ao entrar novamente."
                : "Use a mesma conta Google do celular para manter tudo sincronizado."}
            </span>
          </div>

          {(erroValidacao || erro) && (
            <div className="alerta-erro" style={{ marginBottom: "16px" }}>
              {erroValidacao || erro}
            </div>
          )}

          {!modoEmailCadastrado ? (
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: "#0f172a",
                  marginBottom: "8px",
                }}
              >
                Quem vai usar este acesso?
              </label>
              <div className="grupo-perfil" style={{ marginBottom: "20px" }}>
                <button
                  type="button"
                  className={`btn-perfil ${
                    tipoPerfil === "PACIENTE" ? "ativo" : ""
                  }`}
                  onClick={() => {
                    setErroValidacao(null);
                    setTipoPerfil("PACIENTE");
                  }}
                >
                  <span style={{ fontSize: "24px" }}>👤</span>
                  <span>Sou Paciente</span>
                </button>

                <button
                  type="button"
                  className={`btn-perfil ${
                    tipoPerfil === "CUIDADOR" ? "ativo" : ""
                  }`}
                  onClick={() => {
                    setErroValidacao(null);
                    setTipoPerfil("CUIDADOR");
                  }}
                >
                  <span style={{ fontSize: "24px" }}>🤝</span>
                  <span>Sou Cuidador(a)</span>
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "10px",
                  padding: "12px 0",
                }}
              >
                <div
                  ref={googleBtnRef}
                  style={{
                    minHeight: "44px",
                    display: "flex",
                    justifyContent: "center",
                    opacity: carregando ? 0.6 : 1,
                    pointerEvents: carregando ? "none" : "auto",
                  }}
                />
                {!googleSdkPronto && (
                  <span style={{ fontSize: "13px", color: "#64748b" }}>
                    Carregando botão oficial do Google...
                  </span>
                )}
                {carregando && (
                  <span
                    style={{
                      fontSize: "14px",
                      fontWeight: 600,
                      color: "#0f4c81",
                    }}
                  >
                    Conectando com sua conta Google...
                  </span>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitEmail}>
              <div className="campo-grupo" style={{ marginBottom: "18px" }}>
                <label
                  htmlFor="email"
                  style={{ fontWeight: 700, color: "#0f172a" }}
                >
                  Endereço de E-mail Cadastrado
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="exemplo@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn-primario"
                disabled={carregando}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  fontSize: "15px",
                  fontWeight: 700,
                }}
              >
                {carregando
                  ? "Conectando..."
                  : "Entrar com E-mail Cadastrado →"}
              </button>
            </form>
          )}

          <div
            style={{
              marginTop: "20px",
              paddingTop: "16px",
              borderTop: "1px solid #e2e8f0",
              textAlign: "center",
            }}
          >
            <p
              style={{
                margin: "0 0 10px",
                fontSize: "13px",
                color: "#64748b",
              }}
            >
              {modoEmailCadastrado
                ? "Primeira vez por aqui?"
                : "Já possui uma conta cadastrada sem Google?"}
            </p>
            <button
              type="button"
              className="btn-secundario"
              style={{ width: "100%", fontWeight: 700 }}
              onClick={() => {
                setErroValidacao(null);
                setModoEmailCadastrado(!modoEmailCadastrado);
              }}
            >
              {modoEmailCadastrado
                ? "Voltar para Entrar com Google"
                : "Entrar com E-mail Cadastrado"}
            </button>
          </div>
        </div>

        <div
          style={{
            backgroundColor: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "14px 16px",
          }}
        >
          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "#0f4c81",
              marginBottom: "4px",
            }}
          >
            Cuide da saúde de quem você ama.
          </div>
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              color: "#475569",
              lineHeight: 1.5,
            }}
          >
            Sincronize horários com o aplicativo móvel, receba lembretes e
            acompanhe o histórico de doses em tempo real.
          </p>
        </div>
      </aside>
    </div>
  );
}
