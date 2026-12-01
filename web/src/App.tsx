import { useState } from "react";
import { useAuthController } from "./controllers/useAuthController";
import { LandingPageView } from "./views/LandingPageView";
import { LoginView } from "./views/LoginView";
import { MedicacoesView } from "./views/MedicacoesView";
import { PainelVinculoView } from "./views/PainelVinculoView";

export function App() {
  const {
    usuario,
    vinculos,
    carregando,
    erro,
    mensagemSucesso,
    entrarComGoogleToken,
    entrarComEmailCadastrado,
    vincularPorCodigo,
    desvincular,
    sair,
  } = useAuthController();

  const [telaPublica, setTelaPublica] = useState<"LANDING" | "LOGIN">(
    "LANDING",
  );
  const [telaLogada, setTelaLogada] = useState<"MEDICACOES" | "VINCULOS">(
    "MEDICACOES",
  );

  if (!usuario) {
    if (telaPublica === "LANDING") {
      return (
        <LandingPageView onAcessarSistema={() => setTelaPublica("LOGIN")} />
      );
    }

    return (
      <div style={{ position: "relative" }}>
        <button
          type="button"
          onClick={() => setTelaPublica("LANDING")}
          style={{
            position: "fixed",
            top: "16px",
            left: "16px",
            zIndex: 40,
            padding: "8px 14px",
            fontSize: "13px",
            fontWeight: 700,
            borderRadius: "8px",
            border: "1px solid rgba(255, 255, 255, 0.25)",
            backgroundColor: "rgba(15, 23, 42, 0.85)",
            color: "#f8fafc",
            cursor: "pointer",
          }}
        >
          ← Voltar ao Início
        </button>
        <LoginView
          carregando={carregando}
          erro={erro}
          onEntrarComGoogleToken={entrarComGoogleToken}
          onEntrarComEmailCadastrado={entrarComEmailCadastrado}
        />
      </div>
    );
  }

  if (telaLogada === "VINCULOS") {
    return (
      <div>
        <div style={{ padding: "12px 16px 0" }}>
          <button
            type="button"
            className="btn-secundario"
            onClick={() => setTelaLogada("MEDICACOES")}
          >
            ← Voltar para Medicações e Doses
          </button>
        </div>
        <PainelVinculoView
          usuario={usuario}
          vinculos={vinculos}
          carregando={carregando}
          erro={erro}
          mensagemSucesso={mensagemSucesso}
          onVincular={vincularPorCodigo}
          onDesvincular={desvincular}
          onSair={() => {
            sair();
            setTelaPublica("LANDING");
          }}
        />
      </div>
    );
  }

  return (
    <MedicacoesView
      usuario={usuario}
      vinculos={vinculos}
      totalVinculos={vinculos.length}
      onAbrirVinculos={() => setTelaLogada("VINCULOS")}
      onSair={() => {
        sair();
        setTelaPublica("LANDING");
      }}
    />
  );
}

export default App;
