const CHAVE_USUARIO = "cuidamed_usuario_sessao";
const CHAVE_PACIENTE_ALVO = "cuidamed_paciente_alvo_id";

export interface SessaoUsuario {
  id: number;
  nome?: string;
  email?: string;
  tipoPerfil?: string;
  codigoVinculo?: string;
  fotoUrl?: string;
  [chave: string]: unknown;
}

export function salvarSessao(usuario: SessaoUsuario): void {
  if (!usuario || usuario.id == null) return;
  localStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
}

export function obterSessaoAtiva(): SessaoUsuario | null {
  const bruto = localStorage.getItem(CHAVE_USUARIO);
  if (!bruto) return null;

  try {
    const parseado = JSON.parse(bruto) as SessaoUsuario;
    if (!parseado || typeof parseado !== "object" || parseado.id == null) {
      localStorage.removeItem(CHAVE_USUARIO);
      return null;
    }
    return parseado;
  } catch (_) {
    localStorage.removeItem(CHAVE_USUARIO);
    return null;
  }
}

export function definirPacienteAlvoId(pacienteId: number | null): void {
  if (
    pacienteId != null &&
    Number.isFinite(Number(pacienteId)) &&
    Number(pacienteId) > 0
  ) {
    localStorage.setItem(CHAVE_PACIENTE_ALVO, String(Number(pacienteId)));
  } else {
    localStorage.removeItem(CHAVE_PACIENTE_ALVO);
  }
}

export function obterPacienteAlvoId(): number | null {
  const bruto = localStorage.getItem(CHAVE_PACIENTE_ALVO);
  if (!bruto) return null;
  const parsed = Number(bruto);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function obterUsuarioIdAtivo(): number | null {
  const usuario = obterSessaoAtiva();
  if (!usuario || usuario.id == null) return null;

  if (String(usuario.tipoPerfil ?? "").toUpperCase() === "CUIDADOR") {
    const pacienteAlvo = obterPacienteAlvoId();
    if (pacienteAlvo != null) {
      return pacienteAlvo;
    }
  }

  return Number(usuario.id);
}

export function obterHeadersAutenticados(
  incluirJson = true,
  usuarioIdOverride?: number | null,
): Record<string, string> {
  const headers: Record<string, string> = {};

  if (incluirJson) {
    headers["Content-Type"] = "application/json";
    headers["Accept"] = "application/json";
  }

  const usuarioId =
    usuarioIdOverride !== undefined ? usuarioIdOverride : obterUsuarioIdAtivo();

  if (usuarioId != null) {
    headers["X-Usuario-Id"] = String(usuarioId);
  }

  return headers;
}

export function encerrarSessao(): void {
  localStorage.removeItem(CHAVE_USUARIO);
  localStorage.removeItem(CHAVE_PACIENTE_ALVO);
}
