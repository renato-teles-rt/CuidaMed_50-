import type {
  ConsumptionHistoryEntry,
  HistoryPeriodFilter,
  SupportTicket,
  SupportTicketStatus,
} from "../types/cuidamedModulo";
import { loadCareModuleState, saveCareModuleState } from "./careModuleStorage";
import {
  obterHeadersAutenticados,
  obterUsuarioIdAtivo,
} from "./sessionService";

interface RegistroDoseBackend {
  id: number;
  dataHoraPrevista?: string | null;
  dataHoraTomada?: string | null;
  status?: string | null;
  observacao?: string | null;
  agendamento?: {
    id?: number | null;
    nomeMedicamento?: string | null;
    dosagem?: string | null;
    horario?: string | null;
  } | null;
}

interface ChamadoSuporteBackend {
  id: number;
  assunto: string;
  descricao: string;
  status: string;
  criadoEm: string;
  resolvidoEm?: string | null;
}

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") ||
  "http://localhost:8080";

function normalizarStatusChamado(status?: string | null): SupportTicketStatus {
  if (status === "Em Análise") return "Em Análise";
  if (status === "Resolvido") return "Resolvido";
  return "Aberto";
}

function mapearDoseParaHistorico(
  dose: RegistroDoseBackend,
): ConsumptionHistoryEntry {
  const nome = dose.agendamento?.nomeMedicamento?.trim() || "Medicamento";
  const dosagem = dose.agendamento?.dosagem?.trim() || "Dosagem não informada";
  const takenAt =
    dose.dataHoraTomada || dose.dataHoraPrevista || new Date().toISOString();

  return {
    id: String(dose.id),
    medicationId:
      dose.agendamento?.id != null
        ? String(dose.agendamento.id)
        : `dose_${dose.id}`,
    medicationName: nome,
    dosage: dosagem,
    takenAt,
  };
}

function mapearChamadoParaTicket(
  chamado: ChamadoSuporteBackend,
): SupportTicket {
  return {
    id: String(chamado.id),
    subject: chamado.assunto,
    description: chamado.descricao,
    status: normalizarStatusChamado(chamado.status),
    createdAt: chamado.criadoEm,
  };
}

function buildHeaders(incluirJson = false): Record<string, string> {
  return obterHeadersAutenticados(incluirJson);
}

async function fetchComTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 3500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export const careModuleApiService = {
  async buscarHistoricoConsumo(
    period?: HistoryPeriodFilter,
  ): Promise<{ entries: ConsumptionHistoryEntry[]; offlineFallback: boolean }> {
    const params = new URLSearchParams();
    if (period?.from) params.set("inicio", period.from);
    if (period?.to) params.set("fim", period.to);
    const query = params.toString() ? `?${params.toString()}` : "";

    try {
      const response = await fetchComTimeout(
        `${API_BASE_URL}/api/doses/historico${query}`,
        { headers: buildHeaders(false) },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as RegistroDoseBackend[];
      const mapped = data.map(mapearDoseParaHistorico);

      if (!period?.from && !period?.to) {
        const estadoLocal = loadCareModuleState();
        saveCareModuleState({ ...estadoLocal, history: mapped });
      }

      return { entries: mapped, offlineFallback: false };
    } catch {
      const estadoLocal = loadCareModuleState();
      return { entries: estadoLocal.history, offlineFallback: true };
    }
  },

  async reverterDoseParaPendente(doseId: number): Promise<boolean> {
    try {
      const response = await fetchComTimeout(
        `${API_BASE_URL}/api/doses/${doseId}/pendente`,
        {
          method: "PUT",
          headers: buildHeaders(false),
        },
      );
      return response.ok;
    } catch {
      return false;
    }
  },

  async buscarChamadoAtivo(
    usuarioId?: number,
  ): Promise<{ ticket: SupportTicket | null; offlineFallback: boolean }> {
    const estadoLocal = loadCareModuleState();
    const idEfetivo = usuarioId ?? obterUsuarioIdAtivo();
    if (idEfetivo == null) {
      return { ticket: estadoLocal.supportTicket, offlineFallback: true };
    }

    try {
      const response = await fetchComTimeout(
        `${API_BASE_URL}/api/suporte/ativo?usuarioId=${encodeURIComponent(String(idEfetivo))}`,
        { headers: buildHeaders(false) },
      );
      if (response.status === 204) {
        saveCareModuleState({ ...estadoLocal, supportTicket: null });
        return { ticket: null, offlineFallback: false };
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as ChamadoSuporteBackend;
      const ticket = mapearChamadoParaTicket(data);
      saveCareModuleState({ ...estadoLocal, supportTicket: ticket });
      return { ticket, offlineFallback: false };
    } catch {
      return { ticket: estadoLocal.supportTicket, offlineFallback: true };
    }
  },

  async abrirChamadoSuporte(payload: {
    usuarioId?: number;
    assunto: string;
    descricao: string;
  }): Promise<{ ticket: SupportTicket; offlineFallback: boolean }> {
    const estadoLocal = loadCareModuleState();
    const idEfetivo = payload.usuarioId ?? obterUsuarioIdAtivo();

    if (idEfetivo != null) {
      try {
        const response = await fetchComTimeout(`${API_BASE_URL}/api/suporte`, {
          method: "POST",
          headers: buildHeaders(true),
          body: JSON.stringify({
            usuarioId: idEfetivo,
            assunto: payload.assunto,
            descricao: payload.descricao,
          }),
        });

        if (response.status === 409) {
          const msg = await response.text();
          throw new Error(
            msg ||
              "Já existe um chamado aberto ou em análise para este usuário.",
          );
        }

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const criado = (await response.json()) as ChamadoSuporteBackend;
        const ticket = mapearChamadoParaTicket(criado);
        saveCareModuleState({ ...estadoLocal, supportTicket: ticket });
        return { ticket, offlineFallback: false };
      } catch (err) {
        if (
          err instanceof Error &&
          err.message.includes("já existe um chamado")
        ) {
          throw err;
        }
      }
    }

    const ticketLocal: SupportTicket = {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}`,
      subject: payload.assunto,
      description: payload.descricao,
      status: "Aberto",
      createdAt: new Date().toISOString(),
    };
    saveCareModuleState({ ...estadoLocal, supportTicket: ticketLocal });
    return { ticket: ticketLocal, offlineFallback: true };
  },

  async resolverChamadoSuporte(
    ticket: SupportTicket,
  ): Promise<{ ticket: SupportTicket; offlineFallback: boolean }> {
    const estadoLocal = loadCareModuleState();
    const numericId = Number(ticket.id);

    if (
      !Number.isNaN(numericId) &&
      Number.isInteger(numericId) &&
      numericId > 0
    ) {
      try {
        const response = await fetchComTimeout(
          `${API_BASE_URL}/api/suporte/${numericId}/resolver`,
          {
            method: "PUT",
            headers: buildHeaders(false),
          },
        );
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const atualizado = (await response.json()) as ChamadoSuporteBackend;
        const resolvido = mapearChamadoParaTicket(atualizado);
        saveCareModuleState({ ...estadoLocal, supportTicket: resolvido });
        return { ticket: resolvido, offlineFallback: false };
      } catch {
        // Fallback local se back-end estiver offline
      }
    }

    const resolvidoLocal: SupportTicket = { ...ticket, status: "Resolvido" };
    saveCareModuleState({ ...estadoLocal, supportTicket: resolvidoLocal });
    return { ticket: resolvidoLocal, offlineFallback: true };
  },
};
