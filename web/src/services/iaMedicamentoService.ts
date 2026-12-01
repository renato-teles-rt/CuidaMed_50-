const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

export interface ConsultaIaPayload {
  tipoConsulta: "BULA" | "INTERACAO";
  medicamentoPrincipal: string;
  outrosMedicamentos?: string[];
}

export interface DadosOficiaisMedicamento {
  encontradoNaBaseOficial: boolean;
  nomeOficial: string;
  principioAtivo: string;
  classeTerapeutica: string;
  numeroRegistroAnvisa: string;
  fabricante: string;
  disponivelNoSus: boolean;
  linkBulaOficialAnvisa: string;
  fonteDados: string;
}

export interface ConsultaIaResultado {
  resposta: string;
  avisoSeguranca: string;
  dadosOficiais?: DadosOficiaisMedicamento;
}

export const iaMedicamentoService = {
  async consultarMedicamento(
    payload: ConsultaIaPayload,
  ): Promise<ConsultaIaResultado> {
    const response = await fetch(
      `${API_BASE_URL}/api/ia/consultar-medicamento`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    if (!response.ok) {
      const erroBody = await response.json().catch(() => null);
      throw new Error(
        erroBody?.erro ||
          `Erro ${response.status}: Não foi possível consultar a I.A. no momento.`,
      );
    }

    return response.json() as Promise<ConsultaIaResultado>;
  },
};
