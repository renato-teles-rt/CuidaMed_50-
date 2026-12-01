import React, { useMemo, useState } from "react";
import type {
  ConsumptionHistoryEntry,
  HistoryPeriodFilter,
} from "../types/cuidamedModulo";

export interface TemaMedicacoes {
  fundoPagina: string;
  fundoNavbar: string;
  fundoCard: string;
  fundoCardInterno: string;
  fundoAdiado: string;
  borda: string;
  bordaSuave: string;
  bordaAdiado: string;
  textoPrincipal: string;
  textoSecundario: string;
  corNavbar: string;
  primaria: string;
  primariaBotao: string;
  badgeBg: string;
  badgeTexto: string;
  inputBg: string;
  inputTexto: string;
  btnSecundarioBg: string;
  btnSecundarioTexto: string;
  trilhoProgresso: string;
  avisoBg: string;
  avisoBorda: string;
  avisoTexto: string;
}

interface HistoricoConsumoPanelProps {
  history: ConsumptionHistoryEntry[];
  tema: TemaMedicacoes;
  onVoltarInicio: () => void;
}

interface ResumoMedicacaoConsumida {
  chaveUnica: string;
  medicationName: string;
  dosage: string;
  totalTomadas: number;
  ultimaTomada: string;
}

const PAGE_SIZE = 50;

export function createCareModuleId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizarNomeMedicamento(nome: string): string {
  return nome
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function formatarDosagemExibicao(dosagem?: string | null): string {
  const texto = (dosagem ?? "").trim();
  if (!texto) return "Dosagem não informada";

  if (/(mg|comprimido|comprimidos|ml|gota|gotas)\b/i.test(texto)) {
    return texto;
  }

  const normalizado = texto.replace(",", ".");
  const numero = Number.parseFloat(normalizado);
  if (!Number.isNaN(numero) && /^[0-9]+(?:[.,][0-9]+)?$/.test(texto)) {
    const textoNum = Number.isInteger(numero) ? String(numero) : texto;
    return numero === 1 ? "1 comprimido" : `${textoNum} comprimidos`;
  }

  return texto;
}

function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return "Data não disponível";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export const HistoricoConsumoPanel: React.FC<HistoricoConsumoPanelProps> = ({
  history,
  tema,
  onVoltarInicio,
}) => {
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedPeriod, setAppliedPeriod] = useState<HistoryPeriodFilter>({
    from: "",
    to: "",
  });
  const [filterMessage, setFilterMessage] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const handleFilterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setFilterMessage("A data inicial deve ser anterior à data final.");
      return;
    }

    setVisibleCount(PAGE_SIZE);
    setAppliedPeriod({ from: fromInput, to: toInput });
    setFilterMessage("Período aplicado ao histórico.");
  };

  const handleClearFilter = () => {
    setFromInput("");
    setToInput("");
    setAppliedPeriod({ from: "", to: "" });
    setFilterMessage("");
    setVisibleCount(PAGE_SIZE);
  };

  // Lista única por medicamento (cada medicamento aparece apenas 1 vez)
  const medicacoesRegistradasUnicas = useMemo<
    ResumoMedicacaoConsumida[]
  >(() => {
    const mapa = new Map<
      string,
      ResumoMedicacaoConsumida & { medidas: Set<string> }
    >();

    const ordenados = [...history].sort(
      (a, b) => Date.parse(b.takenAt) - Date.parse(a.takenAt),
    );

    for (const entry of ordenados) {
      const nomeLimpo = entry.medicationName.trim();
      const chaveUnica = normalizarNomeMedicamento(nomeLimpo);
      if (!chaveUnica) continue;

      const dosagemLimpa = formatarDosagemExibicao(entry.dosage);
      const timestampAtual = Date.parse(entry.takenAt);
      const existente = mapa.get(chaveUnica);

      if (!existente) {
        mapa.set(chaveUnica, {
          chaveUnica,
          medicationName: nomeLimpo,
          dosage: dosagemLimpa,
          totalTomadas: 1,
          ultimaTomada: entry.takenAt,
          medidas: new Set([dosagemLimpa]),
        });
      } else {
        existente.totalTomadas += 1;
        existente.medidas.add(dosagemLimpa);

        const timestampAnterior = Date.parse(existente.ultimaTomada);
        if (
          !Number.isNaN(timestampAtual) &&
          (Number.isNaN(timestampAnterior) ||
            timestampAtual > timestampAnterior)
        ) {
          existente.ultimaTomada = entry.takenAt;
          existente.medicationName = nomeLimpo;
        }
      }
    }

    return Array.from(mapa.values())
      .map(({ medidas, ...item }) => ({
        ...item,
        dosage: Array.from(medidas).join(" • "),
      }))
      .sort((a, b) =>
        a.medicationName.localeCompare(b.medicationName, "pt-BR"),
      );
  }, [history]);

  // Todas as tomadas registradas (sem agrupar), filtradas por período e ordenadas da mais recente para a mais antiga
  const sortedFilteredHistory = useMemo(() => {
    const fromTime = appliedPeriod.from
      ? new Date(`${appliedPeriod.from}T00:00:00`).getTime()
      : Number.NEGATIVE_INFINITY;

    let untilExclusive = Number.POSITIVE_INFINITY;
    if (appliedPeriod.to) {
      const endDate = new Date(`${appliedPeriod.to}T00:00:00`);
      endDate.setDate(endDate.getDate() + 1);
      untilExclusive = endDate.getTime();
    }

    return history
      .map((entry) => ({ entry, timestamp: Date.parse(entry.takenAt) }))
      .filter(
        ({ timestamp }) => timestamp >= fromTime && timestamp < untilExclusive,
      )
      .sort((first, second) => second.timestamp - first.timestamp)
      .map(({ entry }) => entry);
  }, [history, appliedPeriod]);

  const visibleHistory = sortedFilteredHistory.slice(0, visibleCount);
  const remainingCount = Math.max(
    0,
    sortedFilteredHistory.length - visibleCount,
  );

  const cardStyle: React.CSSProperties = {
    backgroundColor: tema.fundoCardInterno,
    color: tema.textoPrincipal,
    border: `1px solid ${tema.borda}`,
    borderRadius: "8px",
    padding: "16px",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 12px",
    fontSize: "14px",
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
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "22px",
        }}
      >
        <div>
          <p
            style={{
              fontSize: "12px",
              letterSpacing: "0.08em",
              color: tema.textoSecundario,
              margin: 0,
              fontWeight: 700,
            }}
          >
            ACOMPANHAMENTO · CUIDAMED 50+
          </p>
          <h2
            style={{
              margin: "4px 0 0",
              fontSize: "18px",
              color: tema.primaria,
            }}
          >
            Histórico de Consumo
          </h2>
        </div>

        <button
          type="button"
          onClick={onVoltarInicio}
          style={{
            width: "auto",
            margin: 0,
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

      {/* Lista única por medicamento para identificar quais já foram registrados para consumo */}
      <section
        aria-labelledby="med-list-heading"
        style={{ marginBottom: "28px" }}
      >
        <h3
          id="med-list-heading"
          style={{ margin: "0 0 4px", fontSize: "16px" }}
        >
          Lista de medicações ({medicacoesRegistradasUnicas.length})
        </h3>
        <p
          style={{
            color: tema.textoSecundario,
            margin: "0 0 12px",
            fontSize: "13px",
          }}
        >
          Identifique quais medicações já tiveram consumo registrado. Cada
          medicação aparece apenas uma vez.
        </p>

        {medicacoesRegistradasUnicas.length === 0 ? (
          <div
            style={{
              ...cardStyle,
              color: tema.textoSecundario,
              fontSize: "14px",
            }}
          >
            Nenhuma medicação registrada para consumo até o momento. Confirme
            uma dose na aba Início para aparecer aqui.
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "10px",
            }}
          >
            {medicacoesRegistradasUnicas.map((med) => (
              <article key={med.chaveUnica} style={cardStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <h4 style={{ margin: 0, fontSize: "15px" }}>
                    {med.medicationName}
                  </h4>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: "999px",
                      backgroundColor: tema.badgeBg,
                      color: tema.badgeTexto,
                      border: `1px solid ${tema.borda}`,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {med.totalTomadas}{" "}
                    {med.totalTomadas === 1 ? "tomada" : "tomadas"}
                  </span>
                </div>

                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: "13px",
                    color: tema.textoSecundario,
                  }}
                >
                  Medida: {med.dosage}
                </p>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "12px",
                    color: tema.textoSecundario,
                  }}
                >
                  Última tomada: {formatDateTime(med.ultimaTomada)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Histórico completo de todas as tomadas registradas */}
      <section aria-labelledby="history-heading">
        <p
          style={{
            fontSize: "12px",
            letterSpacing: "0.08em",
            color: tema.textoSecundario,
            margin: 0,
            fontWeight: 700,
          }}
        >
          REGISTROS DE TOMADAS
        </p>
        <h3 id="history-heading" style={{ margin: "4px 0", fontSize: "16px" }}>
          Histórico de consumo ({sortedFilteredHistory.length})
        </h3>
        <p
          style={{
            color: tema.textoSecundario,
            margin: "0 0 14px",
            fontSize: "13px",
          }}
        >
          Exibe todas as medicações tomadas, independentemente de quantas vezes
          o mesmo medicamento foi registrado. As mais recentes aparecem
          primeiro.
        </p>

        <form
          onSubmit={handleFilterSubmit}
          style={{
            ...cardStyle,
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            alignItems: "flex-end",
            marginBottom: "14px",
          }}
        >
          <label style={{ display: "grid", gap: "4px", fontSize: "13px" }}>
            <span>De</span>
            <input
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              style={{ ...inputStyle, width: "auto" }}
            />
          </label>

          <label style={{ display: "grid", gap: "4px", fontSize: "13px" }}>
            <span>Até</span>
            <input
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              style={{ ...inputStyle, width: "auto" }}
            />
          </label>

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="submit"
              style={{
                width: "auto",
                margin: 0,
                backgroundColor: tema.primariaBotao,
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                padding: "9px 16px",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Filtrar
            </button>
            <button
              type="button"
              onClick={handleClearFilter}
              style={{
                width: "auto",
                margin: 0,
                backgroundColor: tema.btnSecundarioBg,
                color: tema.btnSecundarioTexto,
                border: `1px solid ${tema.borda}`,
                borderRadius: "8px",
                padding: "9px 14px",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Limpar
            </button>
          </div>
        </form>

        {filterMessage && (
          <p
            role="status"
            aria-live="polite"
            style={{
              margin: "0 0 12px",
              fontWeight: 600,
              fontSize: "13px",
              color: tema.primaria,
            }}
          >
            {filterMessage}
          </p>
        )}

        {history.length === 0 ? (
          <div
            style={{
              ...cardStyle,
              color: tema.textoSecundario,
              fontSize: "14px",
            }}
          >
            As tomadas registradas aparecerão aqui com o dia e o horário.
          </div>
        ) : sortedFilteredHistory.length === 0 ? (
          <div
            style={{
              ...cardStyle,
              color: tema.textoSecundario,
              fontSize: "14px",
            }}
          >
            Nenhuma tomada encontrada nesse período.
          </div>
        ) : (
          <div style={{ display: "grid", gap: "10px" }}>
            {visibleHistory.map((entry) => (
              <article
                key={entry.id}
                style={{
                  ...cardStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    fontWeight: 700,
                    color: tema.primaria,
                    fontSize: "16px",
                  }}
                >
                  ✓
                </span>
                <div>
                  <h4 style={{ margin: 0, fontSize: "15px" }}>
                    {entry.medicationName}
                  </h4>
                  <p
                    style={{
                      margin: "2px 0",
                      fontSize: "13px",
                      color: tema.textoSecundario,
                    }}
                  >
                    {formatarDosagemExibicao(entry.dosage)}
                  </p>
                  <time
                    dateTime={entry.takenAt}
                    style={{ fontSize: "12px", color: tema.textoSecundario }}
                  >
                    {formatDateTime(entry.takenAt)}
                  </time>
                </div>
              </article>
            ))}

            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                style={{
                  ...cardStyle,
                  textAlign: "center",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Carregar mais registros ({remainingCount})
              </button>
            )}
          </div>
        )}
      </section>
    </section>
  );
};
