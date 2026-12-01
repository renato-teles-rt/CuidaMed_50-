import { obterTokenGoogleAgendaWeb } from "./googleAgendaWeb";
import { obterHeadersAutenticados } from "./sessionService";

export interface AgendamentoDTO {
  id?: number | null;
  estoqueId?: number | null;
  nomeMedicamento: string;
  dosagem?: string | null;
  horario: string; // Ex.: "08:00" ou "08:00:00"
  horarioPreAviso?: string | null;
  ativo?: boolean;
  googleEventId?: string | null;
}

export type StatusDose = "PENDENTE" | "TOMADO" | "ATRASADO" | "PULADO";

export interface RegistroDoseDTO {
  id: number;
  agendamento: AgendamentoDTO;
  dataHoraPrevista: string;
  dataHoraTomada?: string | null;
  status: StatusDose;
  observacao?: string | null;
}

const API_BASE = "http://localhost:8080/api";

function normalizarHorario(horario: string): string {
  const limpo = horario.trim();
  if (/^\d{2}:\d{2}$/.test(limpo)) {
    return `${limpo}:00`;
  }
  return limpo;
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers = obterHeadersAutenticados(true);

  if (extra) {
    Object.assign(headers, extra);
  }

  return headers;
}

function resolverGoogleToken(googleToken?: string): string | undefined {
  const direto = googleToken?.trim();
  if (direto) return direto;
  const armazenado = obterTokenGoogleAgendaWeb()?.trim();
  return armazenado || undefined;
}

async function parseError(res: Response, fallback: string): Promise<never> {
  let msg = fallback;
  try {
    const data = await res.json();
    if (data?.erro) msg = data.erro;
    else if (data?.message) msg = data.message;
  } catch {
    // Mantém mensagem padrão se o corpo não for JSON
  }
  const error = new Error(msg) as Error & { status?: number };
  error.status = res.status;
  throw error;
}

export const agendamentoDoseService = {
  async listarAgendamentos(): Promise<AgendamentoDTO[]> {
    const res = await fetch(`${API_BASE}/agendamentos`, {
      method: "GET",
      headers: buildHeaders(),
    });
    if (!res.ok)
      await parseError(res, "Não foi possível carregar os agendamentos.");
    return res.json();
  },

  async criarAgendamento(
    payload: AgendamentoDTO,
    googleToken?: string,
  ): Promise<AgendamentoDTO> {
    const extraHeaders: Record<string, string> = {};
    const tokenFinal = resolverGoogleToken(googleToken);
    if (tokenFinal) {
      extraHeaders["X-Google-Token"] = tokenFinal;
    }

    const res = await fetch(`${API_BASE}/agendamentos`, {
      method: "POST",
      headers: buildHeaders(extraHeaders),
      body: JSON.stringify({
        ...payload,
        horario: normalizarHorario(payload.horario),
        ativo: payload.ativo ?? true,
      }),
    });
    if (!res.ok) {
      await parseError(
        res,
        res.status === 409
          ? "Já existe um agendamento ativo nesse horário."
          : "Erro ao salvar o agendamento.",
      );
    }
    return res.json();
  },

  async atualizarAgendamento(
    id: number,
    payload: AgendamentoDTO,
    googleToken?: string,
  ): Promise<AgendamentoDTO> {
    const extraHeaders: Record<string, string> = {};
    const tokenFinal = resolverGoogleToken(googleToken);
    if (tokenFinal) {
      extraHeaders["X-Google-Token"] = tokenFinal;
    }

    const res = await fetch(`${API_BASE}/agendamentos/${id}`, {
      method: "PUT",
      headers: buildHeaders(extraHeaders),
      body: JSON.stringify({
        ...payload,
        horario: normalizarHorario(payload.horario),
        ativo: payload.ativo ?? true,
      }),
    });
    if (!res.ok) {
      await parseError(
        res,
        res.status === 409
          ? "Conflito de horário com outro agendamento ativo."
          : "Erro ao atualizar o agendamento.",
      );
    }
    return res.json();
  },

  async desativarAgendamento(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/agendamentos/${id}`, {
      method: "DELETE",
      headers: buildHeaders(),
    });
    if (!res.ok) await parseError(res, "Erro ao desativar o agendamento.");
  },

  async listarDosesHoje(): Promise<RegistroDoseDTO[]> {
    const res = await fetch(`${API_BASE}/doses/hoje`, {
      method: "GET",
      headers: buildHeaders(),
    });
    if (!res.ok)
      await parseError(res, "Não foi possível carregar as doses de hoje.");
    return res.json();
  },

  async confirmarDoseTomada(
    id: number,
    observacao?: string,
  ): Promise<RegistroDoseDTO> {
    const query = observacao?.trim()
      ? `?observacao=${encodeURIComponent(observacao.trim())}`
      : "";
    const res = await fetch(`${API_BASE}/doses/${id}/tomar${query}`, {
      method: "PUT",
      headers: buildHeaders(),
    });
    if (!res.ok) await parseError(res, "Não foi possível confirmar a dose.");
    return res.json();
  },

  async marcarDosePulada(
    id: number,
    observacao?: string,
  ): Promise<RegistroDoseDTO> {
    const query = observacao?.trim()
      ? `?observacao=${encodeURIComponent(observacao.trim())}`
      : "";
    const res = await fetch(`${API_BASE}/doses/${id}/pular${query}`, {
      method: "PUT",
      headers: buildHeaders(),
    });
    if (!res.ok)
      await parseError(res, "Não foi possível registrar a dose como pulada.");
    return res.json();
  },

  async listarHistoricoDose(agendamentoId: number): Promise<RegistroDoseDTO[]> {
    const res = await fetch(`${API_BASE}/doses/agendamento/${agendamentoId}`, {
      method: "GET",
      headers: buildHeaders(),
    });
    if (!res.ok)
      await parseError(res, "Não foi possível carregar o histórico de doses.");
    return res.json();
  },
};
