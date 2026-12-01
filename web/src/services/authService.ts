import axios from "axios";
import type { TipoPerfil, Usuario, VinculoFamiliar } from "../models/Usuario";
import { obterHeadersAutenticados } from "./sessionService";

const api = axios.create({
  baseURL: "http://localhost:8080/api/auth",
});

function extrairMensagemErro(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      { erro?: unknown; message?: unknown } | undefined;
    if (data && typeof data === "object") {
      if (typeof data.erro === "string" && data.erro.trim().length > 0) {
        return data.erro;
      }
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        return data.message;
      }
    }
    if (error.response?.status === 403) {
      return "Acesso negado: você não possui permissão ou vínculo ativo para esta operação.";
    }
  }
  return fallback;
}

export const authService = {
  // Autenticação real via Google Identity Services (POST /api/auth/google-token) - igual ao Mobile
  async loginComContaGoogleNativa(
    idToken: string,
    tipoPerfil: TipoPerfil,
  ): Promise<Usuario> {
    try {
      const response = await api.post<Usuario>("/google-token", {
        idToken,
        tipoPerfil,
      });
      return response.data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(error, "Falha ao autenticar com a conta Google."),
      );
    }
  },

  // Login ou cadastro simplificado (POST /api/auth/google)
  async loginGoogle(
    nome: string,
    email: string,
    tipoPerfil: TipoPerfil,
    fotoUrl?: string,
  ): Promise<Usuario> {
    try {
      const response = await api.post<Usuario>("/google", {
        nome,
        email,
        fotoUrl: fotoUrl || "",
        tipoPerfil,
      });
      return response.data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(error, "Falha ao autenticar usuário."),
      );
    }
  },

  // Recuperar perfil pelo e-mail (GET /api/auth/recuperar)
  async recuperarPerfil(email: string): Promise<Usuario> {
    try {
      const response = await api.get<Usuario>("/recuperar", {
        params: { email },
      });
      return response.data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(error, "Não foi possível recuperar o perfil."),
      );
    }
  },

  // Vincular Cuidador ao Paciente pelo código de 6 dígitos (POST /api/auth/vincular)
  async vincularFamiliar(
    cuidadorId: number,
    codigoVinculo: string,
  ): Promise<VinculoFamiliar> {
    try {
      const headers = obterHeadersAutenticados(true, cuidadorId);
      const response = await api.post<VinculoFamiliar>(
        "/vincular",
        {
          cuidadorId,
          codigoVinculo: codigoVinculo.trim().toUpperCase(),
        },
        { headers },
      );
      return response.data;
    } catch (error) {
      throw new Error(extrairMensagemErro(error, "Erro ao vincular perfil."));
    }
  },

  // Listar pacientes vinculados a um cuidador (GET /api/auth/cuidador/{id}/pacientes)
  async listarPacientesDoCuidador(
    cuidadorId: number,
  ): Promise<VinculoFamiliar[]> {
    try {
      const headers = obterHeadersAutenticados(false);
      const response = await api.get<VinculoFamiliar[]>(
        `/cuidador/${cuidadorId}/pacientes`,
        { headers },
      );
      return response.data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(
          error,
          "Não foi possível carregar os pacientes vinculados.",
        ),
      );
    }
  },

  // Listar cuidadores vinculados a um paciente (GET /api/auth/paciente/{id}/cuidadores)
  async listarCuidadoresDoPaciente(
    pacienteId: number,
  ): Promise<VinculoFamiliar[]> {
    try {
      const headers = obterHeadersAutenticados(false);
      const response = await api.get<VinculoFamiliar[]>(
        `/paciente/${pacienteId}/cuidadores`,
        { headers },
      );
      return response.data;
    } catch (error) {
      throw new Error(
        extrairMensagemErro(
          error,
          "Não foi possível carregar os cuidadores vinculados.",
        ),
      );
    }
  },

  // Desvincular cuidador/paciente (DELETE /api/auth/vincular/{vinculoId}) - RN01
  async desvincularFamiliar(vinculoId: number): Promise<void> {
    try {
      const headers = obterHeadersAutenticados(false);
      await api.delete(`/vincular/${vinculoId}`, { headers });
    } catch (error) {
      throw new Error(extrairMensagemErro(error, "Erro ao encerrar vínculo."));
    }
  },
};
