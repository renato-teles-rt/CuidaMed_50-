import React, { useState } from "react";
import {
  iaMedicamentoService,
  type ConsultaIaResultado,
} from "../services/iaMedicamentoService";

interface TemaPainelIa {
  fundoCard: string;
  fundoCardInterno: string;
  borda: string;
  textoPrincipal: string;
  textoSecundario: string;
  primaria: string;
  primariaBotao: string;
  badgeBg: string;
  badgeTexto: string;
  inputBg: string;
  inputTexto: string;
  btnSecundarioBg: string;
  btnSecundarioTexto: string;
}

interface PesquisaIaPanelProps {
  tema: TemaPainelIa;
  medicamentosAtivosUsuario: string[];
  onVoltarInicio: () => void;
}

export const PesquisaIaPanel: React.FC<PesquisaIaPanelProps> = ({
  tema,
  medicamentosAtivosUsuario,
  onVoltarInicio,
}) => {
  const [modo, setModo] = useState<"BULA" | "INTERACAO">("BULA");
  const [medicamentoPrincipal, setMedicamentoPrincipal] = useState("");
  const [outrosRemediosTexto, setOutrosRemediosTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ConsultaIaResultado | null>(null);

  function preencherComRemediosCadastrados() {
    const unicos = Array.from(new Set(medicamentosAtivosUsuario));
    setOutrosRemediosTexto(unicos.join(", "));
  }

  async function handleConsultar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setResultado(null);

    const nomeLimpo = medicamentoPrincipal.trim();
    if (!nomeLimpo) {
      setErro("Digite o nome do medicamento que deseja pesquisar.");
      return;
    }

    const listaOutros = outrosRemediosTexto
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (modo === "INTERACAO" && listaOutros.length === 0) {
      setErro("Informe pelo menos um outro medicamento para comparar.");
      return;
    }

    setCarregando(true);
    try {
      const res = await iaMedicamentoService.consultarMedicamento({
        tipoConsulta: modo,
        medicamentoPrincipal: nomeLimpo,
        outrosMedicamentos: modo === "INTERACAO" ? listaOutros : undefined,
      });
      setResultado(res);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao processar consulta.",
      );
    } finally {
      setCarregando(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "10px 12px",
    fontSize: "15px",
    borderRadius: "8px",
    border: `1px solid ${tema.borda}`,
    backgroundColor: tema.inputBg,
    color: tema.inputTexto,
  };

  return (
    <section
      style={{
        backgroundColor: tema.fundoCard,
        border: `1px solid ${tema.borda}`,
        borderRadius: "10px",
        padding: "24px",
        maxWidth: "900px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "18px", color: tema.primaria }}>
            Pesquisa Inteligente de Bulas e Interações (I.A.)
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "14px",
              color: tema.textoSecundario,
            }}
          >
            Traduza bulas para uma linguagem fácil ou verifique se um remédio
            combina com os outros que você já toma.
          </p>
        </div>

        <button
          type="button"
          onClick={onVoltarInicio}
          style={{
            padding: "8px 14px",
            fontSize: "13px",
            fontWeight: 700,
            borderRadius: "8px",
            border: `1px solid ${tema.borda}`,
            backgroundColor: tema.btnSecundarioBg,
            color: tema.btnSecundarioTexto,
            cursor: "pointer",
          }}
        >
          Voltar para Doses Ativas
        </button>
      </div>

      <div style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
        <button
          type="button"
          onClick={() => {
            setModo("BULA");
            setResultado(null);
            setErro(null);
          }}
          style={{
            padding: "10px 16px",
            fontSize: "14px",
            fontWeight: 700,
            borderRadius: "8px",
            border: `1px solid ${
              modo === "BULA" ? tema.primariaBotao : tema.borda
            }`,
            backgroundColor:
              modo === "BULA" ? tema.primariaBotao : tema.btnSecundarioBg,
            color: modo === "BULA" ? "#ffffff" : tema.btnSecundarioTexto,
            cursor: "pointer",
          }}
        >
          Simplificar Bula
        </button>

        <button
          type="button"
          onClick={() => {
            setModo("INTERACAO");
            setResultado(null);
            setErro(null);
          }}
          style={{
            padding: "10px 16px",
            fontSize: "14px",
            fontWeight: 700,
            borderRadius: "8px",
            border: `1px solid ${
              modo === "INTERACAO" ? tema.primariaBotao : tema.borda
            }`,
            backgroundColor:
              modo === "INTERACAO" ? tema.primariaBotao : tema.btnSecundarioBg,
            color: modo === "INTERACAO" ? "#ffffff" : tema.btnSecundarioTexto,
            cursor: "pointer",
          }}
        >
          Verificar Interação entre Remédios
        </button>
      </div>

      <form onSubmit={handleConsultar} style={{ display: "grid", gap: "14px" }}>
        <div>
          <label
            htmlFor="ia-med-principal"
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 600,
              marginBottom: "6px",
            }}
          >
            {modo === "BULA"
              ? "Nome do medicamento"
              : "Medicamento que deseja consultar"}
          </label>
          <input
            id="ia-med-principal"
            type="text"
            placeholder="Ex: Losartana, Dipirona, Omeprazol..."
            value={medicamentoPrincipal}
            onChange={(e) => setMedicamentoPrincipal(e.target.value)}
            style={inputStyle}
          />
        </div>

        {modo === "INTERACAO" && (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "6px",
              }}
            >
              <label
                htmlFor="ia-outros-meds"
                style={{ fontSize: "14px", fontWeight: 600 }}
              >
                Outros medicamentos em uso (separados por vírgula)
              </label>

              {medicamentosAtivosUsuario.length > 0 && (
                <button
                  type="button"
                  onClick={preencherComRemediosCadastrados}
                  style={{
                    padding: "4px 10px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: `1px solid ${tema.borda}`,
                    backgroundColor: tema.badgeBg,
                    color: tema.badgeTexto,
                    cursor: "pointer",
                  }}
                >
                  Usar meus remédios ativos
                </button>
              )}
            </div>

            <input
              id="ia-outros-meds"
              type="text"
              placeholder="Ex: AAS, Metformina, Sinvastatina"
              value={outrosRemediosTexto}
              onChange={(e) => setOutrosRemediosTexto(e.target.value)}
              style={inputStyle}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={carregando}
          style={{
            width: "fit-content",
            padding: "10px 20px",
            fontSize: "15px",
            fontWeight: 700,
            borderRadius: "8px",
            border: "none",
            backgroundColor: tema.primariaBotao,
            color: "#ffffff",
            cursor: "pointer",
          }}
        >
          {carregando ? "Consultando I.A..." : "Pesquisar com I.A."}
        </button>
      </form>

      {erro && (
        <div
          style={{
            marginTop: "16px",
            padding: "12px",
            borderRadius: "8px",
            backgroundColor: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: "14px",
          }}
        >
          {erro}
        </div>
      )}

      {resultado && (
        <div
          style={{
            marginTop: "20px",
            padding: "18px",
            borderRadius: "10px",
            backgroundColor: tema.fundoCardInterno,
            border: `1px solid ${tema.borda}`,
          }}
        >
          {resultado.dadosOficiais && (
            <div
              style={{
                marginBottom: "14px",
                padding: "10px 14px",
                borderRadius: "8px",
                backgroundColor: tema.badgeBg,
                border: `1px solid ${tema.borda}`,
                color: tema.badgeTexto,
                fontSize: "13px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <div>
                <strong>Fonte:</strong> {resultado.dadosOficiais.fonteDados}
                {resultado.dadosOficiais.encontradoNaBaseOficial && (
                  <>
                    {" • "}
                    <strong>Princípio ativo:</strong>{" "}
                    {resultado.dadosOficiais.principioAtivo}
                    {resultado.dadosOficiais.disponivelNoSus &&
                      " • Disponível no SUS (RENAME)"}
                  </>
                )}
              </div>

              <a
                href={resultado.dadosOficiais.linkBulaOficialAnvisa}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontWeight: 700,
                  color: tema.primaria,
                  textDecoration: "underline",
                }}
              >
                Abrir Bula Oficial ANVISA
              </a>
            </div>
          )}

          <div
            style={{
              whiteSpace: "pre-line",
              fontSize: "15px",
              lineHeight: 1.7,
              color: tema.textoPrincipal,
            }}
          >
            {resultado.resposta
              .replace(/\*\*/g, "")
              .replace(/^\s*\*\s+/gm, "- ")
              .replace(/\*/g, "")}
          </div>

          <p
            style={{
              marginTop: "16px",
              marginBottom: 0,
              padding: "10px 12px",
              borderRadius: "6px",
              backgroundColor: "#fffbeb",
              border: "1px solid #f59e0b",
              color: "#92400e",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {resultado.avisoSeguranca}
          </p>
        </div>
      )}
    </section>
  );
};
