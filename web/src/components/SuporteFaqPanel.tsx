import React, { useEffect, useState } from "react";
import type { SupportTicket } from "../types/cuidamedModulo";
import {
  createCareModuleId,
  type TemaMedicacoes,
} from "./HistoricoConsumoPanel";

interface SuporteFaqPanelProps {
  ticket: SupportTicket | null;
  tema: TemaMedicacoes;
  supportEmail?: string;
  onSaveTicket: (ticket: SupportTicket) => void;
}

const FAQ_ITEMS = [
  {
    question: "Como registro que tomei uma medicação?",
    answer:
      "Na aba Início ou Histórico, clique em TOMADO ou Registrar tomada. O sistema salva a data e o horário e atualiza o histórico e o progresso diário.",
  },
  {
    question: "Onde ficam salvos meus registros?",
    answer:
      "Seus dados permanecem salvos no navegador/sistema mesmo ao sair da conta (logout), para que você não perca seu acompanhamento.",
  },
  {
    question: "O que faço se esquecer uma dose?",
    answer:
      "A orientação depende da medicação e do horário. Não tome uma dose extra nem altere o tratamento por conta própria. Consulte a bula e fale com seu médico ou farmacêutico para receber uma orientação adequada.",
  },
  {
    question: "Posso mudar a dose ou o horário por aqui?",
    answer:
      "Você pode editar ou adiar horários para organização, mas nunca deve alterar doses ou horários do tratamento por conta própria sem orientação do profissional de saúde.",
  },
  {
    question: "Estou com uma reação ou me sentindo mal. O que fazer?",
    answer:
      "Procure orientação de um profissional de saúde. Em uma emergência, como dificuldade para respirar, desmaio ou inchaço intenso, ligue para o SAMU pelo 192 ou procure um serviço de emergência.",
  },
  {
    question: "Como peço ajuda com um problema técnico?",
    answer:
      "Use o atalho para o suporte técnico e preencha o formulário. Depois, clique em Enviar chamado por e-mail para encaminhar sua solicitação à equipe.",
  },
];

function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return "Data não disponível";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function hasActiveSupportTicket(ticket: SupportTicket | null): boolean {
  return (
    ticket !== null &&
    (ticket.status === "Aberto" || ticket.status === "Em Análise")
  );
}

function createSupportEmailHref(
  ticket: SupportTicket,
  supportEmail: string,
): string {
  const subject = `[CuidaMed 50+] Chamado ${ticket.id}: ${ticket.subject}`;
  const body = [
    `Chamado: ${ticket.id}`,
    `Status: ${ticket.status}`,
    `Aberto em: ${formatDateTime(ticket.createdAt)}`,
    "",
    ticket.description,
  ].join("\n");

  return `mailto:${supportEmail}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;
}

export const SuporteFaqPanel: React.FC<SuporteFaqPanelProps> = ({
  ticket,
  tema,
  supportEmail = "suporte@cuidamed50.com.br",
  onSaveTicket,
}) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [feedback, setFeedback] = useState("");

  const isActive = hasActiveSupportTicket(ticket);

  useEffect(() => {
    if (!isActive && ticket?.status === "Resolvido") {
      setFeedback(
        "Chamado resolvido. Você já pode abrir uma nova solicitação.",
      );
    }
  }, [isActive, ticket?.status]);

  const handleOpenTicket = (event: React.FormEvent) => {
    event.preventDefault();

    if (hasActiveSupportTicket(ticket)) {
      setFeedback("Você já possui um chamado aberto ou em análise.");
      return;
    }

    const trimmedSubject = subject.trim();
    const trimmedDescription = description.trim();
    if (!trimmedSubject || !trimmedDescription) {
      return;
    }

    const newTicket: SupportTicket = {
      id: createCareModuleId(),
      subject: trimmedSubject,
      description: trimmedDescription,
      status: "Aberto",
      createdAt: new Date().toISOString(),
    };

    onSaveTicket(newTicket);
    setSubject("");
    setDescription("");
    setFeedback(
      "Chamado registrado. Use o botão abaixo para encaminhá-lo à equipe técnica.",
    );
  };

  const handleResolveTicket = () => {
    if (!ticket || !hasActiveSupportTicket(ticket)) {
      return;
    }

    const confirmed = window.confirm(
      "Confirma que o suporte resolveu este chamado?",
    );
    if (!confirmed) {
      return;
    }

    onSaveTicket({ ...ticket, status: "Resolvido" });
    setFeedback("Chamado resolvido. Você já pode abrir uma nova solicitação.");
  };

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
        maxWidth: "820px",
      }}
    >
      <p
        style={{
          fontSize: "12px",
          letterSpacing: "0.08em",
          color: tema.textoSecundario,
          margin: 0,
          fontWeight: 700,
        }}
      >
        AJUDA · CUIDAMED 50+
      </p>
      <h2 style={{ margin: "4px 0", fontSize: "18px", color: tema.primaria }}>
        Perguntas frequentes
      </h2>
      <p
        style={{
          color: tema.textoSecundario,
          margin: "0 0 14px",
          fontSize: "14px",
        }}
      >
        Informações sobre o uso do sistema e segurança.
      </p>

      <a
        href="#cuidamed-support-area"
        style={{
          ...cardStyle,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          textDecoration: "none",
          marginBottom: "18px",
          fontWeight: 700,
          fontSize: "14px",
        }}
      >
        <span>Precisa de ajuda? Ir para o suporte técnico</span>
        <span aria-hidden="true">→</span>
      </a>

      <div style={{ display: "grid", gap: "10px", marginBottom: "28px" }}>
        {FAQ_ITEMS.map((item, index) => {
          const isExpanded = openIndex === index;
          return (
            <article key={item.question} style={cardStyle}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setOpenIndex(isExpanded ? null : index)}
                style={{
                  width: "100%",
                  background: "transparent",
                  border: "none",
                  color: "inherit",
                  padding: 0,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  textAlign: "left",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span>{item.question}</span>
                <span aria-hidden="true">{isExpanded ? "⌃" : "⌄"}</span>
              </button>

              {isExpanded && (
                <p
                  style={{
                    marginTop: "10px",
                    marginBottom: 0,
                    color: tema.textoSecundario,
                    fontSize: "14px",
                    lineHeight: 1.55,
                  }}
                >
                  {item.answer}
                </p>
              )}
            </article>
          );
        })}
      </div>

      <section id="cuidamed-support-area" aria-labelledby="support-heading">
        <p
          style={{
            fontSize: "12px",
            letterSpacing: "0.08em",
            color: tema.textoSecundario,
            margin: 0,
            fontWeight: 700,
          }}
        >
          PRECISA DE AJUDA?
        </p>
        <h3
          id="support-heading"
          style={{ margin: "4px 0", fontSize: "17px", color: tema.primaria }}
        >
          Chamado de suporte técnico
        </h3>
        <p
          style={{
            color: tema.textoSecundario,
            margin: "0 0 14px",
            fontSize: "14px",
          }}
        >
          Registre sua solicitação. Só é possível manter um chamado aberto ou em
          análise por vez.
        </p>

        {ticket && (
          <article style={{ ...cardStyle, marginBottom: "18px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
              }}
            >
              <h4 style={{ margin: 0, fontSize: "15px" }}>{ticket.subject}</h4>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  fontSize: "12px",
                  fontWeight: 700,
                  backgroundColor: isActive ? tema.primariaBotao : "#15803d",
                  color: "#ffffff",
                }}
              >
                {ticket.status}
              </span>
            </div>

            <p
              style={{
                marginTop: "10px",
                marginBottom: "8px",
                fontSize: "14px",
              }}
            >
              {ticket.description}
            </p>
            <time
              dateTime={ticket.createdAt}
              style={{ fontSize: "12px", color: tema.textoSecundario }}
            >
              Aberto em {formatDateTime(ticket.createdAt)}
            </time>

            {isActive && (
              <div style={{ marginTop: "14px", display: "grid", gap: "10px" }}>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <a
                    href={createSupportEmailHref(ticket, supportEmail)}
                    style={{
                      backgroundColor: tema.primariaBotao,
                      color: "#ffffff",
                      textDecoration: "none",
                      borderRadius: "8px",
                      padding: "9px 14px",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    Enviar chamado por e-mail
                  </a>

                  <button
                    type="button"
                    onClick={handleResolveTicket}
                    style={{
                      width: "auto",
                      margin: 0,
                      backgroundColor: tema.btnSecundarioBg,
                      color: tema.btnSecundarioTexto,
                      border: `1px solid ${tema.borda}`,
                      borderRadius: "8px",
                      padding: "9px 14px",
                      fontWeight: 600,
                      fontSize: "13px",
                      cursor: "pointer",
                    }}
                  >
                    Marcar como resolvido
                  </button>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    color: tema.textoSecundario,
                  }}
                >
                  Use esta opção somente depois que o suporte confirmar a
                  resolução.
                </p>
              </div>
            )}
          </article>
        )}

        {!isActive && (
          <form
            onSubmit={handleOpenTicket}
            style={{ ...cardStyle, display: "grid", gap: "12px" }}
          >
            <label style={{ display: "grid", gap: "6px", fontSize: "13px" }}>
              <span>Assunto *</span>
              <input
                type="text"
                maxLength={100}
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex.: Dúvida sobre histórico de doses"
                style={inputStyle}
              />
            </label>

            <label style={{ display: "grid", gap: "6px", fontSize: "13px" }}>
              <span>Descreva como podemos ajudar *</span>
              <textarea
                rows={4}
                maxLength={1200}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva sua dúvida ou solicitação..."
                style={{ ...inputStyle, fontFamily: "inherit" }}
              />
            </label>

            <p
              style={{
                margin: 0,
                fontSize: "12px",
                color: tema.textoSecundario,
              }}
            >
              Após abrir o chamado, use “Enviar chamado por e-mail” para
              encaminhá-lo à equipe técnica.
            </p>

            <div>
              <button
                type="submit"
                style={{
                  width: "auto",
                  margin: 0,
                  backgroundColor: tema.primariaBotao,
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "10px 18px",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                Abrir chamado
              </button>
            </div>
          </form>
        )}

        {feedback && (
          <p
            role="status"
            style={{
              marginTop: "12px",
              marginBottom: 0,
              fontWeight: 600,
              fontSize: "13px",
              color: tema.primaria,
            }}
          >
            {feedback}
          </p>
        )}
      </section>
    </section>
  );
};
