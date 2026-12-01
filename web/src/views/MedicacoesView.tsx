import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import logoCuidaMed from "../assets/logo-cuidamed.png";
import {
  createCareModuleId,
  HistoricoConsumoPanel,
} from "../components/HistoricoConsumoPanel";
import { PesquisaIaPanel } from "../components/PesquisaIaPanel";
import { SuporteFaqPanel } from "../components/SuporteFaqPanel";
import type { Usuario, VinculoFamiliar } from "../models/Usuario";
import {
  agendamentoDoseService,
  type AgendamentoDTO,
  type RegistroDoseDTO,
} from "../services/agendamentoDoseService";
import { careModuleApiService } from "../services/careModuleApiService";
import {
  loadCareModuleState,
  saveCareModuleState,
} from "../services/careModuleStorage";
import {
  conectarGoogleAgendaWeb,
  limparTokenGoogleAgendaWeb,
} from "../services/googleAgendaWeb";
import {
  definirPacienteAlvoId,
  obterPacienteAlvoId,
} from "../services/sessionService";
import type {
  CareModuleState,
  ConsumptionHistoryEntry,
  SupportTicket,
} from "../types/cuidamedModulo";

interface MedicacoesViewProps {
  usuario: Usuario;
  vinculos?: VinculoFamiliar[];
  totalVinculos: number;
  onAbrirVinculos: () => void;
  onSair: () => void;
}

interface ItemDoseWeb {
  chave: string;
  doseId?: number;
  agendamentoId?: number;
  nomeMedicamento: string;
  medida: string;
  horario: string;
  horarioPreAviso?: string;
  status: string; // PENDENTE, ADIADO, TOMADO, ATRASADO, PULADO
}

interface ItemEstoqueWeb {
  id: string;
  nome: string;
  dosagem: string;
  horario?: string;
  quantidadeTotal: number;
  quantidadePorDose: number;
  limiteAlertaBaixo: number;
  observacao?: string;
}

interface AlarmeDisparadoWeb {
  idDisparo: string;
  tipo: "PRE_5MIN" | "HORARIO_EXATO";
  item: ItemDoseWeb;
  disparadoEm: string;
}

type AbaNavegacao =
  | "HOME"
  | "HISTORICO"
  | "MEDICACOES"
  | "PESQUISA"
  | "SOBRE_NOS"
  | "FALE_CONOSCO";

const CHAVE_TOKEN_GOOGLE = "cuidamed_google_calendar_token";
const CHAVE_TEMA_NOTURNO = "cuidamed_tema_noturno";
const CHAVE_ESTOQUE_LOCAL = "cuidamed_estoque_catalogo_v1";
const CHAVE_ALARMES_ATIVOS = "cuidamed_alarmes_proprios_ativos";

// Cache em memória para preservar TOMADO e ADIADO ao atualizar/recarregar
const cacheTomadas = new Set<string>();
const cacheAjustesAtivos = new Map<
  string,
  { horario: string; horarioPreAviso: string; status: string }
>();

function obterChaveTokenGoogle(alvoId: number): string {
  return `${CHAVE_TOKEN_GOOGLE}_${alvoId}`;
}

function lerTokenGoogleSalvo(alvoId: number): string {
  const chaveAlvo = obterChaveTokenGoogle(alvoId);
  return (
    sessionStorage.getItem(chaveAlvo) ??
    localStorage.getItem(chaveAlvo) ??
    sessionStorage.getItem(CHAVE_TOKEN_GOOGLE) ??
    localStorage.getItem(CHAVE_TOKEN_GOOGLE) ??
    ""
  );
}

function formatarHoraCurta(hora?: string | null): string {
  if (!hora || !hora.trim()) return "--:--";
  const semFracao = hora.trim().split(".")[0].split(",")[0];
  const partes = semFracao.split(":");
  if (partes.length >= 2) {
    return `${partes[0].padStart(2, "0")}:${partes[1].padStart(2, "0")}`;
  }
  return semFracao;
}

function adicionarMinutos(horaHhMm: string, minutosExtra: number): string {
  const partes = horaHhMm.split(":");
  const h = Number.parseInt(partes[0] ?? "8", 10) || 8;
  const m = Number.parseInt(partes[1] ?? "0", 10) || 0;
  const total = (((h * 60 + m + minutosExtra) % 1440) + 1440) % 1440;
  const nh = String(Math.floor(total / 60)).padStart(2, "0");
  const nm = String(total % 60).padStart(2, "0");
  return `${nh}:${nm}`;
}

function horaAtualHhMm(): string {
  const agora = new Date();
  const hh = String(agora.getHours()).padStart(2, "0");
  const mm = String(agora.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function dataAtualChave(): string {
  const agora = new Date();
  const y = agora.getFullYear();
  const m = String(agora.getMonth() + 1).padStart(2, "0");
  const d = String(agora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function tocarCampainhaAlarme(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(10, ctx.currentTime);
    compressor.ratio.setValueAtTime(8, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.2, ctx.currentTime);
    compressor.connect(ctx.destination);

    const notas = [880, 1174.66, 1318.51, 880, 1174.66, 1318.51];

    notas.forEach((freq, idx) => {
      const atrasoCiclo = idx >= 3 ? 0.25 : 0;
      const inicio = ctx.currentTime + idx * 0.24 + atrasoCiclo;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, inicio);

      gain.gain.setValueAtTime(0.001, inicio);
      gain.gain.exponentialRampToValueAtTime(0.95, inicio + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.22);

      osc.connect(gain);
      gain.connect(compressor);

      osc.start(inicio);
      osc.stop(inicio + 0.23);
    });
  } catch {
    // Navegador pode bloquear áudio automático antes de interação do usuário
  }
}

function formatarMedida(valorBruto: string, usarComprimidos: boolean): string {
  const limpo = valorBruto.trim().replace(",", ".");
  if (!limpo) return usarComprimidos ? "1 comprimido" : "50 mg";
  const numero = Number.parseFloat(limpo);
  if (Number.isNaN(numero)) return usarComprimidos ? "1 comprimido" : "50 mg";
  const textoNum = Number.isInteger(numero) ? String(numero) : limpo;
  if (usarComprimidos) {
    return numero === 1 ? "1 comprimido" : `${textoNum} comprimidos`;
  }
  return `${textoNum} mg`;
}

function extrairDadosMedida(medida: string): {
  usarComprimidos: boolean;
  valorNumerico: string;
} {
  const texto = medida.trim().toLowerCase();
  const ehMg = texto.includes("mg");
  const matchNumero = texto.match(/[0-9]+(?:[.,][0-9]+)?/);
  return {
    usarComprimidos: !ehMg,
    valorNumerico: matchNumero ? matchNumero[0] : "1",
  };
}

function chaveItem(
  doseId?: number,
  agendamentoId?: number | null,
  nome?: string,
  horario?: string,
): string {
  if (doseId != null) return `dose_${doseId}`;
  if (agendamentoId != null) return `ag_${agendamentoId}`;
  return `${(nome ?? "").trim().toLowerCase()}|${(horario ?? "").trim()}`;
}

function carregarEstoqueLocal(usuarioId: string | number): ItemEstoqueWeb[] {
  const chaveUsuario = String(usuarioId);
  try {
    const bruto = localStorage.getItem(
      `${CHAVE_ESTOQUE_LOCAL}_${chaveUsuario}`,
    );
    if (!bruto) return [];
    const parsed = JSON.parse(bruto);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((raw) => ({
      id: String(raw.id ?? createCareModuleId()),
      nome: String(raw.nome ?? "Medicamento"),
      dosagem: String(raw.dosagem ?? "1 comprimido"),
      horario: raw.horario ? String(raw.horario) : undefined,
      quantidadeTotal: Math.max(0, Number(raw.quantidadeTotal ?? 0) || 0),
      quantidadePorDose: Math.max(1, Number(raw.quantidadePorDose ?? 1) || 1),
      limiteAlertaBaixo: Math.max(1, Number(raw.limiteAlertaBaixo ?? 5) || 5),
      observacao: raw.observacao ? String(raw.observacao) : undefined,
    }));
  } catch {
    return [];
  }
}

function salvarEstoqueLocal(
  usuarioId: string | number,
  itens: ItemEstoqueWeb[],
): void {
  const chaveUsuario = String(usuarioId);
  try {
    localStorage.setItem(
      `${CHAVE_ESTOQUE_LOCAL}_${chaveUsuario}`,
      JSON.stringify(itens),
    );
  } catch {
    // Ignora erro de quota do localStorage
  }
}

function ehEstoqueBaixo(item: ItemEstoqueWeb): boolean {
  return item.quantidadeTotal <= item.limiteAlertaBaixo;
}

export function MedicacoesView({
  usuario,
  vinculos = [],
  totalVinculos,
  onAbrirVinculos,
  onSair,
}: MedicacoesViewProps) {
  const ehCuidador =
    String(usuario.tipoPerfil ?? "").toUpperCase() === "CUIDADOR";

  const opcoesPacientes = useMemo(() => {
    if (!ehCuidador) return [];
    return vinculos.filter((v) => v.ativo !== false && v.paciente);
  }, [ehCuidador, vinculos]);

  const [pacienteAlvoId, setPacienteAlvoId] = useState<number | null>(() => {
    if (!ehCuidador) return Number(usuario.id);
    return obterPacienteAlvoId();
  });

  useEffect(() => {
    if (!ehCuidador) {
      definirPacienteAlvoId(null);
      setPacienteAlvoId(Number(usuario.id));
      return;
    }

    if (opcoesPacientes.length > 0) {
      const atualValido = opcoesPacientes.some(
        (v) => v.paciente?.id === pacienteAlvoId,
      );
      if (!atualValido) {
        const primeiroId = opcoesPacientes[0].paciente!.id;
        definirPacienteAlvoId(primeiroId);
        setPacienteAlvoId(primeiroId);
      }
    }
  }, [ehCuidador, opcoesPacientes, pacienteAlvoId, usuario.id]);

  const idAlvoEfetivo = useMemo(() => {
    if (ehCuidador && pacienteAlvoId != null) return pacienteAlvoId;
    return Number(usuario.id);
  }, [ehCuidador, pacienteAlvoId, usuario.id]);

  const nomePacienteAlvo = useMemo(() => {
    if (!ehCuidador) return usuario.nome;
    const encontrado = opcoesPacientes.find(
      (v) => v.paciente?.id === idAlvoEfetivo,
    );
    return encontrado?.paciente?.nome || "Paciente vinculado";
  }, [ehCuidador, opcoesPacientes, idAlvoEfetivo, usuario.nome]);

  const rotuloSincronizacaoAgenda = useMemo(() => {
    if (ehCuidador) {
      return `Cuidador ${usuario.nome} ↔ Paciente ${nomePacienteAlvo}`;
    }
    return `Paciente ${usuario.nome}`;
  }, [ehCuidador, usuario.nome, nomePacienteAlvo]);

  const [modoNoturno, setModoNoturno] = useState<boolean>(() => {
    return localStorage.getItem(CHAVE_TEMA_NOTURNO) === "true";
  });

  const [alarmesAtivos, setAlarmesAtivos] = useState<boolean>(() => {
    const salvo = localStorage.getItem(CHAVE_ALARMES_ATIVOS);
    return salvo === null ? true : salvo === "true";
  });
  const [permissaoNotificacao, setPermissaoNotificacao] = useState<string>(
    () => {
      if (typeof Notification === "undefined") return "unsupported";
      return Notification.permission;
    },
  );
  const [alarmeNaTela, setAlarmeNaTela] = useState<AlarmeDisparadoWeb | null>(
    null,
  );
  const alarmesJaDisparadosRef = useRef<Set<string>>(new Set());

  const [abaAtiva, setAbaAtiva] = useState<AbaNavegacao>("HOME");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ultimoTomado, setUltimoTomado] = useState<{
    item: ItemDoseWeb;
    registroHistoricoId?: string;
    quantidadeDescontada?: number;
  } | null>(null);

  const [dosesAtivas, setDosesAtivas] = useState<ItemDoseWeb[]>([]);
  const [totalTomadasHoje, setTotalTomadasHoje] = useState<number>(0);

  const [estoque, setEstoque] = useState<ItemEstoqueWeb[]>(() =>
    carregarEstoqueLocal(idAlvoEfetivo),
  );

  useEffect(() => {
    setEstoque(carregarEstoqueLocal(idAlvoEfetivo));
  }, [idAlvoEfetivo]);

  const [buscaEstoque, setBuscaEstoque] = useState("");
  const [apenasAlertasEstoque, setApenasAlertasEstoque] = useState(false);
  const listaEstoqueRef = useRef<HTMLDivElement | null>(null);

  const [nomeCatalogo, setNomeCatalogo] = useState("");
  const [usarComprimidosCatalogo, setUsarComprimidosCatalogo] = useState(true);
  const [medidaCatalogoRaw, setMedidaCatalogoRaw] = useState("");
  const [qtdTotalCatalogoRaw, setQtdTotalCatalogoRaw] = useState("");
  const [qtdPorDoseCatalogoRaw, setQtdPorDoseCatalogoRaw] = useState("1");
  const [limiteAlertaCatalogoRaw, setLimiteAlertaCatalogoRaw] = useState("5");
  const [obsCatalogo, setObsCatalogo] = useState("");
  const [erroCatalogo, setErroCatalogo] = useState<string | null>(null);
  const [salvandoCatalogo, setSalvandoCatalogo] = useState(false);

  const [itemEstoqueEditando, setItemEstoqueEditando] =
    useState<ItemEstoqueWeb | null>(null);
  const [editEstNome, setEditEstNome] = useState("");
  const [editEstDosagem, setEditEstDosagem] = useState("");
  const [editEstTotal, setEditEstTotal] = useState("0");
  const [editEstPorDose, setEditEstPorDose] = useState("1");
  const [editEstLimite, setEditEstLimite] = useState("5");
  const [editEstObs, setEditEstObs] = useState("");

  const [moduloCuidado, setModuloCuidado] = useState<CareModuleState>(() => {
    try {
      return loadCareModuleState();
    } catch {
      return { medications: [], history: [], supportTicket: null };
    }
  });

  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    "TODOS" | "PENDENTE" | "ADIADO"
  >("TODOS");

  const [googleToken, setGoogleToken] = useState<string>(() =>
    lerTokenGoogleSalvo(
      ehCuidador && obterPacienteAlvoId() != null
        ? Number(obterPacienteAlvoId())
        : Number(usuario.id),
    ),
  );
  const [conectandoGoogle, setConectandoGoogle] = useState(false);

  useEffect(() => {
    setGoogleToken(lerTokenGoogleSalvo(idAlvoEfetivo));
  }, [idAlvoEfetivo]);

  const [nomeRemedio, setNomeRemedio] = useState("");
  const [usarComprimidos, setUsarComprimidos] = useState(true);
  const [medidaRaw, setMedidaRaw] = useState("");
  const [horarioNovo, setHorarioNovo] = useState("08:00");
  const [estoqueInicialRaw, setEstoqueInicialRaw] = useState("");
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const [itemAdiando, setItemAdiando] = useState<ItemDoseWeb | null>(null);
  const [horaPersonalizada, setHoraPersonalizada] = useState("08:30");

  const [itemEditando, setItemEditando] = useState<ItemDoseWeb | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editUsarComprimidos, setEditUsarComprimidos] = useState(true);
  const [editMedidaRaw, setEditMedidaRaw] = useState("");
  const [editHorario, setEditHorario] = useState("08:00");
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [erroEdicao, setErroEdicao] = useState<string | null>(null);

  const [itemExcluindo, setItemExcluindo] = useState<ItemDoseWeb | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const tema = useMemo(
    () =>
      modoNoturno
        ? {
            fundoPagina: "#021330",
            fundoNavbar: "#021330",
            fundoCard: "#081d45",
            fundoCardInterno: "#041536",
            fundoAdiado: "#291d0a",
            borda: "#1e3a8a",
            bordaSuave: "#172554",
            bordaAdiado: "#d97706",
            textoPrincipal: "#f1f5f9",
            textoSecundario: "#94a3b8",
            corNavbar: "#ffffff",
            primaria: "#38bdf8",
            primariaBotao: "#0284c7",
            badgeBg: "rgba(56, 189, 248, 0.14)",
            badgeTexto: "#ffffff",
            inputBg: "#041536",
            inputTexto: "#f8fafc",
            btnSecundarioBg: "#041536",
            btnSecundarioTexto: "#e2e8f0",
            trilhoProgresso: "#1e3a8a",
            avisoBg: "#064e3b",
            avisoBorda: "#059669",
            avisoTexto: "#d1fae5",
          }
        : {
            fundoPagina: "#f1f5f9",
            fundoNavbar: "#ffffff",
            fundoCard: "#ffffff",
            fundoCardInterno: "#f8fafc",
            fundoAdiado: "#fffbeb",
            borda: "#cbd5e1",
            bordaSuave: "#e2e8f0",
            bordaAdiado: "#f59e0b",
            textoPrincipal: "#0f172a",
            textoSecundario: "#475569",
            corNavbar: "#0f4c81",
            primaria: "#0f4c81",
            primariaBotao: "#0f4c81",
            badgeBg: "#e3f0fa",
            badgeTexto: "#0f4c81",
            inputBg: "#ffffff",
            inputTexto: "#0f172a",
            btnSecundarioBg: "#ffffff",
            btnSecundarioTexto: "#334155",
            trilhoProgresso: "#e2e8f0",
            avisoBg: "#e6f4ea",
            avisoBorda: "#b7dfbf",
            avisoTexto: "#137333",
          },
    [modoNoturno],
  );

  function dispararNotificacaoEAlarme(
    item: ItemDoseWeb,
    tipo: "PRE_5MIN" | "HORARIO_EXATO",
    idDisparo: string,
  ) {
    tocarCampainhaAlarme();

    const titulo =
      tipo === "PRE_5MIN"
        ? `Faltam 5 min: ${item.nomeMedicamento}`
        : `Hora do remédio: ${item.nomeMedicamento}`;
    const corpo = `Dose: ${item.medida} • Horário programado: ${item.horario}`;

    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        const notif = new Notification(titulo, {
          body: corpo,
          icon: logoCuidaMed,
          tag: idDisparo,
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch {
        // Fallback fica garantido pelo modal na tela
      }
    }

    setAlarmeNaTela({
      idDisparo,
      tipo,
      item,
      disparadoEm: horaAtualHhMm(),
    });
  }

  async function solicitarPermissaoNotificacao() {
    if (typeof Notification === "undefined") {
      setAviso(
        "Este navegador não suporta notificações externas, mas o alarme sonoro na tela funciona normalmente.",
      );
      return;
    }
    try {
      const resultado = await Notification.requestPermission();
      setPermissaoNotificacao(resultado);
      if (resultado === "granted") {
        setAviso(
          "Notificações do navegador ativadas para os alarmes de medicamentos!",
        );
      } else {
        setAviso(
          "Permissão de pop-up negada no navegador; o alarme sonoro e o banner na tela continuam ativos.",
        );
      }
    } catch {
      // Ignora erro de API
    }
  }

  function alternarAlarmesProprios() {
    setAlarmesAtivos((prev) => {
      const proximo = !prev;
      localStorage.setItem(CHAVE_ALARMES_ATIVOS, String(proximo));
      if (
        proximo &&
        typeof Notification !== "undefined" &&
        Notification.permission === "default"
      ) {
        void solicitarPermissaoNotificacao();
      }
      return proximo;
    });
  }

  function testarAlarmeAgora() {
    const agora = horaAtualHhMm();
    const alvo: ItemDoseWeb = dosesAtivas[0] ?? {
      chave: "teste_alarme",
      nomeMedicamento: "Exemplo (Losartana)",
      medida: "1 comprimido",
      horario: agora,
      horarioPreAviso: adicionarMinutos(agora, -5),
      status: "PENDENTE",
    };
    dispararNotificacaoEAlarme(alvo, "HORARIO_EXATO", `teste_${Date.now()}`);
  }

  // Motor de verificação de alarmes próprios (RN10: 5 min antes via horarioPreAviso e no horário exato)
  useEffect(() => {
    if (!alarmesAtivos) return;

    function verificarHorarios() {
      const agora = horaAtualHhMm();
      const hoje = dataAtualChave();

      for (const item of dosesAtivas) {
        if (!item.horario || item.horario === "--:--") continue;
        if (item.status === "TOMADO" || cacheTomadas.has(item.chave)) continue;

        const horaPre5Min =
          item.horarioPreAviso && item.horarioPreAviso !== "--:--"
            ? item.horarioPreAviso
            : adicionarMinutos(item.horario, -5);

        const idPre = `${hoje}|${item.chave}|${horaPre5Min}|PRE_5MIN`;
        const idExato = `${hoje}|${item.chave}|${item.horario}|HORARIO_EXATO`;

        if (
          agora === horaPre5Min &&
          !alarmesJaDisparadosRef.current.has(idPre)
        ) {
          alarmesJaDisparadosRef.current.add(idPre);
          dispararNotificacaoEAlarme(item, "PRE_5MIN", idPre);
          break;
        }

        if (
          agora === item.horario &&
          !alarmesJaDisparadosRef.current.has(idExato)
        ) {
          alarmesJaDisparadosRef.current.add(idExato);
          dispararNotificacaoEAlarme(item, "HORARIO_EXATO", idExato);
          break;
        }
      }
    }

    verificarHorarios();
    const intervalo = window.setInterval(verificarHorarios, 10000);
    return () => window.clearInterval(intervalo);
  }, [alarmesAtivos, dosesAtivas]);

  function atualizarEstoque(nextItens: ItemEstoqueWeb[]) {
    const ordenados = [...nextItens].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR"),
    );
    salvarEstoqueLocal(idAlvoEfetivo, ordenados);
    setEstoque(ordenados);
  }

  async function sincronizarEstoqueRemoto(
    acao: "listar" | "salvar" | "remover",
    payload?: unknown,
  ) {
    const api = careModuleApiService as unknown as Record<
      string,
      ((...args: unknown[]) => Promise<unknown>) | undefined
    >;
    try {
      if (acao === "listar" && typeof api.listarEstoque === "function") {
        const res = await api.listarEstoque(idAlvoEfetivo);
        if (Array.isArray(res) && res.length > 0) {
          atualizarEstoque(res as ItemEstoqueWeb[]);
        }
      } else if (acao === "salvar" && typeof api.salvarEstoque === "function") {
        await api.salvarEstoque(idAlvoEfetivo, payload);
      } else if (
        acao === "remover" &&
        typeof api.removerEstoque === "function"
      ) {
        await api.removerEstoque(idAlvoEfetivo, payload);
      }
    } catch {
      // Mantém o estado local caso o endpoint ainda não exista ou esteja offline
    }
  }

  function registrarOuAtualizarEstoque(dados: {
    nome: string;
    dosagem: string;
    horario?: string;
    quantidadeTotal: number;
    quantidadePorDose?: number;
    limiteAlertaBaixo?: number;
    observacao?: string;
    somarQuantidade?: boolean;
  }) {
    const nomeChave = dados.nome.trim().toLowerCase();
    const existente = estoque.find(
      (item) => item.nome.trim().toLowerCase() === nomeChave,
    );

    if (existente) {
      const novaQtd = dados.somarQuantidade
        ? existente.quantidadeTotal + Math.max(0, dados.quantidadeTotal)
        : Math.max(0, dados.quantidadeTotal);

      const atualizado: ItemEstoqueWeb = {
        ...existente,
        dosagem: dados.dosagem || existente.dosagem,
        horario: dados.horario ?? existente.horario,
        quantidadeTotal: novaQtd,
        quantidadePorDose:
          dados.quantidadePorDose && dados.quantidadePorDose > 0
            ? dados.quantidadePorDose
            : existente.quantidadePorDose,
        limiteAlertaBaixo:
          dados.limiteAlertaBaixo && dados.limiteAlertaBaixo > 0
            ? dados.limiteAlertaBaixo
            : existente.limiteAlertaBaixo,
        observacao:
          dados.observacao !== undefined
            ? dados.observacao
            : existente.observacao,
      };

      const proxima = estoque.map((i) =>
        i.id === existente.id ? atualizado : i,
      );
      atualizarEstoque(proxima);
      void sincronizarEstoqueRemoto("salvar", atualizado);
      return atualizado;
    }

    const criado: ItemEstoqueWeb = {
      id: createCareModuleId(),
      nome: dados.nome.trim(),
      dosagem: dados.dosagem,
      horario: dados.horario,
      quantidadeTotal: Math.max(0, dados.quantidadeTotal),
      quantidadePorDose:
        dados.quantidadePorDose && dados.quantidadePorDose > 0
          ? dados.quantidadePorDose
          : 1,
      limiteAlertaBaixo:
        dados.limiteAlertaBaixo && dados.limiteAlertaBaixo > 0
          ? dados.limiteAlertaBaixo
          : 5,
      observacao: dados.observacao,
    };

    atualizarEstoque([...estoque, criado]);
    void sincronizarEstoqueRemoto("salvar", criado);
    return criado;
  }

  function descontarEstoquePorNome(nomeMedicamento: string): {
    descontado: number;
    alerta?: string;
  } {
    const nomeChave = nomeMedicamento.trim().toLowerCase();
    const existente = estoque.find(
      (item) => item.nome.trim().toLowerCase() === nomeChave,
    );
    if (!existente) return { descontado: 0 };

    if (existente.quantidadeTotal <= 0) {
      return {
        descontado: 0,
        alerta: `Estoque de ${existente.nome} já está zerado!`,
      };
    }

    const passo = Math.max(1, existente.quantidadePorDose);
    const descontado = Math.min(existente.quantidadeTotal, passo);
    const restante = Math.max(0, existente.quantidadeTotal - descontado);

    const atualizado: ItemEstoqueWeb = {
      ...existente,
      quantidadeTotal: restante,
    };

    atualizarEstoque(
      estoque.map((i) => (i.id === existente.id ? atualizado : i)),
    );
    void sincronizarEstoqueRemoto("salvar", atualizado);

    if (restante === 0) {
      return {
        descontado,
        alerta: `Estoque de ${existente.nome} zerou! Reponha na aba Medicações.`,
      };
    }
    if (ehEstoqueBaixo(atualizado)) {
      return {
        descontado,
        alerta: `Estoque baixo de ${existente.nome}: ${restante} restante(s).`,
      };
    }
    return { descontado };
  }

  function estornarEstoquePorNome(nomeMedicamento: string, quantidade: number) {
    if (quantidade <= 0) return;
    const nomeChave = nomeMedicamento.trim().toLowerCase();
    const existente = estoque.find(
      (item) => item.nome.trim().toLowerCase() === nomeChave,
    );
    if (!existente) return;

    const atualizado: ItemEstoqueWeb = {
      ...existente,
      quantidadeTotal: existente.quantidadeTotal + quantidade,
    };
    atualizarEstoque(
      estoque.map((i) => (i.id === existente.id ? atualizado : i)),
    );
    void sincronizarEstoqueRemoto("salvar", atualizado);
  }

  function abrirAlertasEstoque() {
    setBuscaEstoque("");
    setApenasAlertasEstoque(true);
    setAbaAtiva("MEDICACOES");
    requestAnimationFrame(() => {
      listaEstoqueRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function alternarFiltroAlertasEstoque() {
    setApenasAlertasEstoque((prev) => {
      const proximo = !prev;
      if (proximo) {
        setBuscaEstoque("");
        requestAnimationFrame(() => {
          listaEstoqueRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
      }
      return proximo;
    });
  }

  function atualizarModuloCuidado(nextState: CareModuleState) {
    try {
      saveCareModuleState(nextState);
      setModuloCuidado(nextState);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar os dados do módulo.",
      );
    }
  }

  async function handleSaveSupportTicket(ticket: SupportTicket) {
    const usuarioIdValido =
      Number.isInteger(idAlvoEfetivo) && idAlvoEfetivo > 0
        ? idAlvoEfetivo
        : undefined;

    try {
      if (ticket.status === "Resolvido") {
        const { ticket: resolvido } =
          await careModuleApiService.resolverChamadoSuporte(ticket);
        atualizarModuloCuidado({
          ...moduloCuidado,
          supportTicket: resolvido,
        });
        return;
      }

      const { ticket: salvo } = await careModuleApiService.abrirChamadoSuporte({
        usuarioId: usuarioIdValido,
        assunto: ticket.subject,
        descricao: ticket.description,
      });
      atualizarModuloCuidado({
        ...moduloCuidado,
        supportTicket: salvo,
      });
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar o chamado de suporte.",
      );
    }
  }

  function alternarModoNoturno() {
    setModoNoturno((anterior) => {
      const proximo = !anterior;
      localStorage.setItem(CHAVE_TEMA_NOTURNO, String(proximo));
      return proximo;
    });
  }

  function salvarTokenGoogle(novoToken: string, alvoId = idAlvoEfetivo) {
    const limpo = novoToken.trim();
    const chaveAlvo = obterChaveTokenGoogle(alvoId);
    setGoogleToken(limpo);
    if (limpo) {
      sessionStorage.setItem(chaveAlvo, limpo);
      localStorage.setItem(chaveAlvo, limpo);
      sessionStorage.setItem(CHAVE_TOKEN_GOOGLE, limpo);
      localStorage.setItem(CHAVE_TOKEN_GOOGLE, limpo);
    } else {
      sessionStorage.removeItem(chaveAlvo);
      localStorage.removeItem(chaveAlvo);
      sessionStorage.removeItem(CHAVE_TOKEN_GOOGLE);
      localStorage.removeItem(CHAVE_TOKEN_GOOGLE);
    }
  }

  async function handleConectarGoogleAgenda() {
    setErro(null);
    setAviso(null);
    setConectandoGoogle(true);
    try {
      const token = await conectarGoogleAgendaWeb();
      salvarTokenGoogle(token, idAlvoEfetivo);
      setAviso(
        `Google Agenda conectado para ${rotuloSincronizacaoAgenda}! Novos horários e adiamentos serão enviados.`,
      );
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível conectar ao Google Agenda.",
      );
    } finally {
      setConectandoGoogle(false);
    }
  }

  function handleDesconectarGoogleAgenda() {
    limparTokenGoogleAgendaWeb();
    salvarTokenGoogle("", idAlvoEfetivo);
    setAviso(
      `Conexão com o Google Agenda removida para ${rotuloSincronizacaoAgenda}.`,
    );
  }

  const sincronizarModuloApi = useCallback(async () => {
    const usuarioIdValido =
      Number.isInteger(idAlvoEfetivo) && idAlvoEfetivo > 0
        ? idAlvoEfetivo
        : undefined;

    const [resHistorico, resChamado] = await Promise.all([
      careModuleApiService.buscarHistoricoConsumo(),
      careModuleApiService.buscarChamadoAtivo(usuarioIdValido),
    ]);

    setModuloCuidado((prev) => {
      const proximoEstado: CareModuleState = {
        ...prev,
        history:
          !resHistorico.offlineFallback || prev.history.length === 0
            ? resHistorico.entries
            : prev.history,
        supportTicket: !resChamado.offlineFallback
          ? resChamado.ticket
          : (resChamado.ticket ?? prev.supportTicket),
      };
      try {
        saveCareModuleState(proximoEstado);
      } catch {
        // Ignora falha de armazenamento local se o estado em memória foi atualizado
      }
      return proximoEstado;
    });
  }, [idAlvoEfetivo]);

  const carregarDados = useCallback(
    async (silencioso = false) => {
      if (!silencioso) {
        setCarregando(true);
        setErro(null);
      }

      let doses: RegistroDoseDTO[] = [];
      let agendamentos: AgendamentoDTO[] = [];

      try {
        doses = await agendamentoDoseService.listarDosesHoje();
      } catch {
        // Continua para carregar agendamentos
      }

      try {
        agendamentos = await agendamentoDoseService.listarAgendamentos();
      } catch (e) {
        if (doses.length === 0) {
          if (!silencioso) {
            setErro(
              e instanceof Error
                ? e.message
                : "Não foi possível carregar as medicações.",
            );
            setCarregando(false);
          }
          return;
        }
      }

      const ativas: ItemDoseWeb[] = [];
      const chavesTomadasServidor = new Set<string>();

      for (const d of doses) {
        const hora = formatarHoraCurta(d.agendamento?.horario);
        const preAviso = d.agendamento?.horarioPreAviso
          ? formatarHoraCurta(d.agendamento.horarioPreAviso)
          : hora !== "--:--"
            ? adicionarMinutos(hora, -5)
            : undefined;
        const medida = d.agendamento?.dosagem?.trim() || "1 comprimido";
        const status = (d.status || "PENDENTE").toUpperCase();
        const nome = d.agendamento?.nomeMedicamento || "Medicamento";
        const agId = d.agendamento?.id ?? undefined;
        const chave = chaveItem(d.id, agId, nome, hora);

        if (status === "TOMADO" || cacheTomadas.has(chave)) {
          chavesTomadasServidor.add(chave);
        } else {
          ativas.push({
            chave,
            doseId: d.id,
            agendamentoId: agId,
            nomeMedicamento: nome,
            medida,
            horario: hora,
            horarioPreAviso: preAviso,
            status,
          });
        }
      }

      for (const ag of agendamentos) {
        if (ag.ativo === false) continue;
        const hora = formatarHoraCurta(ag.horario);
        const preAviso = ag.horarioPreAviso
          ? formatarHoraCurta(ag.horarioPreAviso)
          : hora !== "--:--"
            ? adicionarMinutos(hora, -5)
            : undefined;
        const medida = ag.dosagem?.trim() || "1 comprimido";
        const nome = ag.nomeMedicamento;
        const chave = chaveItem(undefined, ag.id, nome, hora);

        const jaExiste =
          ativas.some(
            (i) =>
              (ag.id != null && i.agendamentoId === ag.id) ||
              (i.nomeMedicamento.toLowerCase() === nome.toLowerCase() &&
                i.horario === hora),
          ) ||
          chavesTomadasServidor.has(chave) ||
          cacheTomadas.has(chave);

        if (cacheTomadas.has(chave)) {
          chavesTomadasServidor.add(chave);
          continue;
        }

        if (!jaExiste) {
          ativas.push({
            chave,
            agendamentoId: ag.id ?? undefined,
            nomeMedicamento: nome,
            medida,
            horario: hora,
            horarioPreAviso: preAviso,
            status: "PENDENTE",
          });
        }
      }

      const ativasFinais: ItemDoseWeb[] = [];
      for (const item of ativas) {
        if (cacheTomadas.has(item.chave)) {
          chavesTomadasServidor.add(item.chave);
          continue;
        }
        const ajuste = cacheAjustesAtivos.get(item.chave);
        if (ajuste) {
          item.horario = ajuste.horario;
          item.horarioPreAviso = ajuste.horarioPreAviso;
          item.status = ajuste.status;
        }
        ativasFinais.push(item);
      }

      ativasFinais.sort((a, b) => a.horario.localeCompare(b.horario));

      setDosesAtivas(ativasFinais);
      setTotalTomadasHoje(chavesTomadasServidor.size);
      await sincronizarModuloApi();
      await sincronizarEstoqueRemoto("listar");
      if (!silencioso) {
        setCarregando(false);
      }
    },
    [sincronizarModuloApi],
  );

  // Carga inicial e re-sincronização ao trocar paciente alvo
  useEffect(() => {
    void carregarDados(false);
  }, [idAlvoEfetivo, carregarDados]);

  // Atualização silenciosa em tempo real (polling a cada 6s + retorno ao foco da aba)
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void carregarDados(true);
      }
    }, 6000);

    const aoFocar = () => {
      if (document.visibilityState === "visible") {
        void carregarDados(true);
      }
    };

    document.addEventListener("visibilitychange", aoFocar);
    window.addEventListener("focus", aoFocar);

    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoFocar);
      window.removeEventListener("focus", aoFocar);
    };
  }, [carregarDados]);

  async function handleMarcarTomado(item: ItemDoseWeb) {
    setErro(null);
    setAviso(null);
    if (alarmeNaTela?.item.chave === item.chave) {
      setAlarmeNaTela(null);
    }

    try {
      if (item.doseId != null) {
        await agendamentoDoseService.confirmarDoseTomada(
          item.doseId,
          `Confirmado por ${usuario.nome}`,
        );
      }

      cacheTomadas.add(item.chave);
      cacheAjustesAtivos.delete(item.chave);

      const { descontado, alerta } = descontarEstoquePorNome(
        item.nomeMedicamento,
      );

      const registroHistoricoId = createCareModuleId();
      const novaEntrada: ConsumptionHistoryEntry = {
        id: registroHistoricoId,
        medicationId:
          item.agendamentoId != null ? String(item.agendamentoId) : item.chave,
        medicationName: item.nomeMedicamento,
        dosage: item.medida,
        takenAt: new Date().toISOString(),
      };

      atualizarModuloCuidado({
        ...moduloCuidado,
        history: [...moduloCuidado.history, novaEntrada],
      });

      setDosesAtivas((prev) => prev.filter((d) => d.chave !== item.chave));
      setTotalTomadasHoje((prev) => prev + 1);
      setUltimoTomado({
        item: { ...item, status: "TOMADO" },
        registroHistoricoId,
        quantidadeDescontada: descontado,
      });
      setAviso(
        alerta
          ? `${item.nomeMedicamento} (${item.horario}) — ${alerta}`
          : `${item.nomeMedicamento} (${item.horario})`,
      );

      if (item.doseId != null) {
        const { entries, offlineFallback } =
          await careModuleApiService.buscarHistoricoConsumo();
        if (!offlineFallback) {
          atualizarModuloCuidado({
            ...moduloCuidado,
            history: entries,
          });
        }
      }
    } catch (e) {
      setErro(
        e instanceof Error ? e.message : "Falha ao confirmar dose como tomada.",
      );
    }
  }

  async function handleDesfazerTomado(payload: {
    item: ItemDoseWeb;
    registroHistoricoId?: string;
    quantidadeDescontada?: number;
  }) {
    const { item, registroHistoricoId, quantidadeDescontada } = payload;

    if (item.doseId != null) {
      await careModuleApiService.reverterDoseParaPendente(item.doseId);
    }

    if (quantidadeDescontada && quantidadeDescontada > 0) {
      estornarEstoquePorNome(item.nomeMedicamento, quantidadeDescontada);
    }

    cacheTomadas.delete(item.chave);
    const restaurado: ItemDoseWeb = { ...item, status: "PENDENTE" };
    setDosesAtivas((prev) =>
      [...prev, restaurado].sort((a, b) => a.horario.localeCompare(b.horario)),
    );
    setTotalTomadasHoje((prev) => Math.max(0, prev - 1));
    if (registroHistoricoId) {
      atualizarModuloCuidado({
        ...moduloCuidado,
        history: moduloCuidado.history.filter(
          (h) => h.id !== registroHistoricoId,
        ),
      });
    }
    if (ultimoTomado?.item.chave === item.chave) {
      setUltimoTomado(null);
    }
    setAviso(
      `${item.nomeMedicamento} (${item.horario}) retornou para Doses Ativas.`,
    );
  }

  async function aplicarAdiar(
    item: ItemDoseWeb,
    novoHorario: string,
    rotulo: string,
  ) {
    setErro(null);
    setAviso(null);
    setUltimoTomado(null);
    setItemAdiando(null);
    if (alarmeNaTela?.item.chave === item.chave) {
      setAlarmeNaTela(null);
    }

    let novoPreAviso = adicionarMinutos(novoHorario, -5);
    const tokenAtivo = googleToken.trim() || lerTokenGoogleSalvo(idAlvoEfetivo);

    try {
      if (item.agendamentoId != null) {
        const atualizadoApi = await agendamentoDoseService.atualizarAgendamento(
          item.agendamentoId,
          {
            id: item.agendamentoId,
            nomeMedicamento: item.nomeMedicamento,
            dosagem: item.medida,
            horario: novoHorario,
            ativo: true,
          },
          tokenAtivo || undefined,
        );
        if (atualizadoApi?.horarioPreAviso) {
          novoPreAviso = formatarHoraCurta(atualizadoApi.horarioPreAviso);
        }
      }

      cacheAjustesAtivos.delete(item.chave);
      const novaChave = chaveItem(
        item.doseId,
        item.agendamentoId,
        item.nomeMedicamento,
        novoHorario,
      );
      cacheAjustesAtivos.set(novaChave, {
        horario: novoHorario,
        horarioPreAviso: novoPreAviso,
        status: "ADIADO",
      });

      setDosesAtivas((prev) =>
        prev
          .map((d) =>
            d.chave === item.chave
              ? {
                  ...d,
                  chave: novaChave,
                  horario: novoHorario,
                  horarioPreAviso: novoPreAviso,
                  status: "ADIADO",
                }
              : d,
          )
          .sort((a, b) => a.horario.localeCompare(b.horario)),
      );

      setAviso(
        `${item.nomeMedicamento} adiado (${rotulo}) para ${novoHorario} (${rotuloSincronizacaoAgenda}). Novo alarme programado.`,
      );
    } catch (e) {
      setErro(
        e instanceof Error
          ? e.message
          : "Não foi possível atualizar o horário.",
      );
    }
  }

  function abrirModalEdicao(item: ItemDoseWeb) {
    const dados = extrairDadosMedida(item.medida);
    setItemEditando(item);
    setEditNome(item.nomeMedicamento);
    setEditUsarComprimidos(dados.usarComprimidos);
    setEditMedidaRaw(dados.valorNumerico);
    setEditHorario(item.horario === "--:--" ? "08:00" : item.horario);
    setErroEdicao(null);
  }

  async function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!itemEditando) return;
    setErroEdicao(null);

    const nomeLimpo = editNome.trim();
    if (!nomeLimpo) {
      setErroEdicao("Informe o nome do medicamento.");
      return;
    }
    if (!editMedidaRaw.trim()) {
      setErroEdicao(
        editUsarComprimidos
          ? "Informe a quantidade de comprimidos."
          : "Informe a dose em mg.",
      );
      return;
    }

    setSalvandoEdicao(true);
    const medidaFormatada = formatarMedida(editMedidaRaw, editUsarComprimidos);
    const tokenAtivo = googleToken.trim() || lerTokenGoogleSalvo(idAlvoEfetivo);

    try {
      if (itemEditando.agendamentoId != null) {
        await agendamentoDoseService.atualizarAgendamento(
          itemEditando.agendamentoId,
          {
            id: itemEditando.agendamentoId,
            nomeMedicamento: nomeLimpo,
            dosagem: medidaFormatada,
            horario: editHorario,
            ativo: true,
          },
          tokenAtivo || undefined,
        );
      }

      cacheAjustesAtivos.delete(itemEditando.chave);
      setItemEditando(null);
      setUltimoTomado(null);
      setAviso(
        `${nomeLimpo} (${medidaFormatada}) atualizado para ${editHorario} (${rotuloSincronizacaoAgenda}).`,
      );
      await carregarDados(false);
    } catch (err) {
      setErroEdicao(
        err instanceof Error ? err.message : "Erro ao salvar alterações.",
      );
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function handleConfirmarExclusao() {
    if (!itemExcluindo) return;
    setExcluindo(true);
    setErro(null);
    setAviso(null);

    try {
      if (itemExcluindo.agendamentoId != null) {
        await agendamentoDoseService.desativarAgendamento(
          itemExcluindo.agendamentoId,
        );
      }

      cacheTomadas.delete(itemExcluindo.chave);
      cacheAjustesAtivos.delete(itemExcluindo.chave);

      setDosesAtivas((prev) =>
        prev.filter((d) => d.chave !== itemExcluindo.chave),
      );
      setAviso(`${itemExcluindo.nomeMedicamento} foi removido dos horários.`);
      setItemExcluindo(null);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível remover o remédio.",
      );
      setItemExcluindo(null);
    } finally {
      setExcluindo(false);
    }
  }

  function handleMedidaChange(valor: string, setter: (v: string) => void) {
    const apenasNumeros = valor.replace(/[^0-9.,]/g, "");
    setter(apenasNumeros);
  }

  function handleInteiroChange(valor: string, setter: (v: string) => void) {
    setter(valor.replace(/[^0-9]/g, ""));
  }

  async function handleSalvarNovoRemedio(e: React.FormEvent) {
    e.preventDefault();
    setErroForm(null);

    const nomeLimpo = nomeRemedio.trim();
    if (!nomeLimpo) {
      setErroForm("Informe o nome do medicamento.");
      return;
    }
    if (!medidaRaw.trim()) {
      setErroForm(
        usarComprimidos
          ? "Informe a quantidade de comprimidos."
          : "Informe a dose em mg.",
      );
      return;
    }

    const estoqueInicialNum = estoqueInicialRaw.trim()
      ? Number.parseInt(estoqueInicialRaw.trim(), 10)
      : null;

    if (
      estoqueInicialRaw.trim() &&
      (estoqueInicialNum == null ||
        Number.isNaN(estoqueInicialNum) ||
        estoqueInicialNum < 0)
    ) {
      setErroForm("Informe um número válido para o estoque inicial.");
      return;
    }

    setSalvandoNovo(true);
    const medidaFormatada = formatarMedida(medidaRaw, usarComprimidos);
    const numeroMedida = Number.parseFloat(medidaRaw.replace(",", ".")) || 1;
    const qtdPorDose =
      usarComprimidos && numeroMedida >= 1 ? Math.ceil(numeroMedida) : 1;
    const tokenAtivo = googleToken.trim() || lerTokenGoogleSalvo(idAlvoEfetivo);

    try {
      const criado = await agendamentoDoseService.criarAgendamento(
        {
          nomeMedicamento: nomeLimpo,
          dosagem: medidaFormatada,
          horario: horarioNovo,
          ativo: true,
        },
        tokenAtivo || undefined,
      );

      if (estoqueInicialNum != null) {
        registrarOuAtualizarEstoque({
          nome: nomeLimpo,
          dosagem: medidaFormatada,
          horario: horarioNovo,
          quantidadeTotal: estoqueInicialNum,
          quantidadePorDose: qtdPorDose,
        });
      }

      const preAvisoSalvo = criado?.horarioPreAviso
        ? formatarHoraCurta(criado.horarioPreAviso)
        : adicionarMinutos(horarioNovo, -5);

      setNomeRemedio("");
      setMedidaRaw("");
      setHorarioNovo("08:00");
      setEstoqueInicialRaw("");
      setUltimoTomado(null);
      setAviso(
        `${nomeLimpo} (${medidaFormatada}) salvo às ${horarioNovo}${
          estoqueInicialNum != null
            ? ` • Estoque: ${estoqueInicialNum} un.`
            : ""
        } • Alarmes programados (${preAvisoSalvo} e ${horarioNovo})${
          tokenAtivo ? ` + Google Agenda (${rotuloSincronizacaoAgenda}).` : "."
        }`,
      );
      await carregarDados(false);
    } catch (err) {
      setErroForm(
        err instanceof Error ? err.message : "Erro ao salvar medicamento.",
      );
    } finally {
      setSalvandoNovo(false);
    }
  }

  async function handleSalvarCatalogoEstoque(e: React.FormEvent) {
    e.preventDefault();
    setErroCatalogo(null);

    const nomeLimpo = nomeCatalogo.trim();
    if (!nomeLimpo) {
      setErroCatalogo("Informe o nome do medicamento.");
      return;
    }

    const totalNum = Number.parseInt(qtdTotalCatalogoRaw.trim(), 10);
    if (!qtdTotalCatalogoRaw.trim() || Number.isNaN(totalNum) || totalNum < 0) {
      setErroCatalogo(
        "Informe a quantidade disponível em estoque (0 ou maior).",
      );
      return;
    }

    const porDoseNum = Number.parseInt(qtdPorDoseCatalogoRaw.trim() || "1", 10);
    const limiteNum = Number.parseInt(
      limiteAlertaCatalogoRaw.trim() || "5",
      10,
    );

    setSalvandoCatalogo(true);
    const medidaFormatada = medidaCatalogoRaw.trim()
      ? formatarMedida(medidaCatalogoRaw, usarComprimidosCatalogo)
      : usarComprimidosCatalogo
        ? "1 comprimido"
        : "50 mg";

    const salvo = registrarOuAtualizarEstoque({
      nome: nomeLimpo,
      dosagem: medidaFormatada,
      quantidadeTotal: totalNum,
      quantidadePorDose:
        Number.isNaN(porDoseNum) || porDoseNum < 1 ? 1 : porDoseNum,
      limiteAlertaBaixo:
        Number.isNaN(limiteNum) || limiteNum < 1 ? 5 : limiteNum,
      observacao: obsCatalogo.trim() || undefined,
    });

    setNomeCatalogo("");
    setMedidaCatalogoRaw("");
    setQtdTotalCatalogoRaw("");
    setQtdPorDoseCatalogoRaw("1");
    setLimiteAlertaCatalogoRaw("5");
    setObsCatalogo("");
    setSalvandoCatalogo(false);
    setAviso(
      `${salvo.nome} salvo no catálogo com ${salvo.quantidadeTotal} unidade(s) em estoque.`,
    );
  }

  function handleAjustarEstoqueRapido(item: ItemEstoqueWeb, delta: number) {
    const novaQtd = Math.max(0, item.quantidadeTotal + delta);
    const atualizado: ItemEstoqueWeb = { ...item, quantidadeTotal: novaQtd };
    atualizarEstoque(estoque.map((i) => (i.id === item.id ? atualizado : i)));
    void sincronizarEstoqueRemoto("salvar", atualizado);
    setAviso(`${item.nome}: estoque atualizado para ${novaQtd} unidade(s).`);
  }

  function abrirModalEditarEstoque(item: ItemEstoqueWeb) {
    setItemEstoqueEditando(item);
    setEditEstNome(item.nome);
    setEditEstDosagem(item.dosagem);
    setEditEstTotal(String(item.quantidadeTotal));
    setEditEstPorDose(String(item.quantidadePorDose));
    setEditEstLimite(String(item.limiteAlertaBaixo));
    setEditEstObs(item.observacao ?? "");
  }

  function handleSalvarEdicaoEstoque(e: React.FormEvent) {
    e.preventDefault();
    if (!itemEstoqueEditando) return;
    const nomeLimpo = editEstNome.trim();
    if (!nomeLimpo) return;

    const total = Math.max(
      0,
      Number.parseInt(editEstTotal.trim() || "0", 10) || 0,
    );
    const porDose = Math.max(
      1,
      Number.parseInt(editEstPorDose.trim() || "1", 10) || 1,
    );
    const limite = Math.max(
      1,
      Number.parseInt(editEstLimite.trim() || "5", 10) || 5,
    );

    const atualizado: ItemEstoqueWeb = {
      ...itemEstoqueEditando,
      nome: nomeLimpo,
      dosagem: editEstDosagem.trim() || itemEstoqueEditando.dosagem,
      quantidadeTotal: total,
      quantidadePorDose: porDose,
      limiteAlertaBaixo: limite,
      observacao: editEstObs.trim() || undefined,
    };

    atualizarEstoque(
      estoque.map((i) => (i.id === itemEstoqueEditando.id ? atualizado : i)),
    );
    void sincronizarEstoqueRemoto("salvar", atualizado);
    setItemEstoqueEditando(null);
    setAviso(`${atualizado.nome} atualizado no catálogo e estoque.`);
  }

  function handleRemoverItemEstoque(item: ItemEstoqueWeb) {
    atualizarEstoque(estoque.filter((i) => i.id !== item.id));
    void sincronizarEstoqueRemoto("remover", item.id);
    setAviso(`${item.nome} removido do catálogo e estoque.`);
  }

  const itensEmAlertaEstoque = useMemo(
    () => estoque.filter(ehEstoqueBaixo),
    [estoque],
  );

  const totalAlertasEstoque = itensEmAlertaEstoque.length;

  const estoqueFiltrado = useMemo(() => {
    const termo = buscaEstoque.trim().toLowerCase();
    return estoque.filter((item) => {
      const bateAlerta = !apenasAlertasEstoque || ehEstoqueBaixo(item);
      const bateBusca =
        !termo ||
        item.nome.toLowerCase().includes(termo) ||
        item.dosagem.toLowerCase().includes(termo) ||
        (item.observacao ?? "").toLowerCase().includes(termo);
      return bateAlerta && bateBusca;
    });
  }, [estoque, buscaEstoque, apenasAlertasEstoque]);

  const totalDoses = useMemo(
    () => dosesAtivas.length + totalTomadasHoje,
    [dosesAtivas.length, totalTomadasHoje],
  );

  const percentualConcluido = useMemo(() => {
    if (totalDoses === 0) return 0;
    return Math.round((totalTomadasHoje / totalDoses) * 100);
  }, [totalTomadasHoje, totalDoses]);

  const proximaDose = useMemo(() => {
    return dosesAtivas.length > 0 ? dosesAtivas[0] : null;
  }, [dosesAtivas]);

  const dosesAtivasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return dosesAtivas.filter((item) => {
      const bateStatus =
        filtroStatus === "TODOS" || item.status === filtroStatus;
      const bateNome =
        !termo ||
        item.nomeMedicamento.toLowerCase().includes(termo) ||
        item.horario.includes(termo);
      return bateStatus && bateNome;
    });
  }, [dosesAtivas, busca, filtroStatus]);

  const itensMenu: { id: AbaNavegacao; label: string; badge?: number }[] = [
    { id: "HOME", label: "Início" },
    { id: "HISTORICO", label: "Histórico" },
    {
      id: "MEDICACOES",
      label: "Medicações",
      badge: totalAlertasEstoque > 0 ? totalAlertasEstoque : undefined,
    },
    { id: "PESQUISA", label: "Pesquisa" },
    { id: "SOBRE_NOS", label: "Sobre Nós" },
    { id: "FALE_CONOSCO", label: "Fale Conosco" },
  ];

  const estiloInput: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 12px",
    fontSize: "14px",
    borderRadius: "8px",
    border: `1px solid ${tema.borda}`,
    backgroundColor: tema.inputBg,
    color: tema.inputTexto,
  };

  const estiloBotaoSecundario: React.CSSProperties = {
    width: "auto",
    margin: 0,
    padding: "7px 12px",
    fontSize: "13px",
    fontWeight: 700,
    borderRadius: "8px",
    border: `1px solid ${tema.borda}`,
    backgroundColor: tema.btnSecundarioBg,
    color: tema.btnSecundarioTexto,
    cursor: "pointer",
    whiteSpace: "nowrap",
  };

  const estiloBotaoNavbar: React.CSSProperties = {
    width: "auto",
    margin: 0,
    padding: "7px 12px",
    fontSize: "13px",
    fontWeight: 700,
    borderRadius: "8px",
    border: `1px solid ${tema.borda}`,
    backgroundColor: tema.btnSecundarioBg,
    color: tema.corNavbar,
    cursor: "pointer",
    whiteSpace: "nowrap",
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        backgroundColor: tema.fundoPagina,
        color: tema.textoPrincipal,
        display: "flex",
        flexDirection: "column",
        transition: "background-color 0.2s ease, color 0.2s ease",
      }}
    >
      <header
        style={{
          backgroundColor: tema.fundoNavbar,
          borderBottom: `1px solid ${tema.borda}`,
          padding: "10px 28px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() => setAbaAtiva("HOME")}
            title="Ir para o Início"
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
            }}
          >
            <img
              src={logoCuidaMed}
              alt="CuidaMed 50+"
              style={{
                height: "68px",
                width: "auto",
                borderRadius: "10px",
                display: "block",
              }}
            />
          </button>

          <span
            style={{
              fontSize: "17px",
              fontWeight: 700,
              color: tema.corNavbar,
              borderLeft: `2px solid ${tema.borda}`,
              paddingLeft: "16px",
              letterSpacing: "-0.01em",
            }}
          >
            {ehCuidador
              ? `${usuario.nome} • Paciente: ${nomePacienteAlvo}`
              : usuario.nome}
          </span>

          {ehCuidador && opcoesPacientes.length > 0 && (
            <select
              aria-label="Selecionar paciente vinculado"
              value={idAlvoEfetivo}
              onChange={(e) => {
                const novoId = Number(e.target.value);
                definirPacienteAlvoId(novoId);
                setPacienteAlvoId(novoId);
              }}
              style={{
                padding: "6px 10px",
                fontSize: "13px",
                fontWeight: 700,
                borderRadius: "6px",
                border: `1px solid ${tema.borda}`,
                backgroundColor: tema.inputBg,
                color: tema.inputTexto,
                cursor: "pointer",
              }}
            >
              {opcoesPacientes.map((v) => (
                <option key={v.id} value={v.paciente!.id}>
                  Paciente: {v.paciente!.nome}
                </option>
              ))}
            </select>
          )}

          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              backgroundColor: tema.badgeBg,
              color: tema.badgeTexto,
              border: `1px solid ${tema.borda}`,
              padding: "5px 11px",
              borderRadius: "6px",
              whiteSpace: "nowrap",
            }}
          >
            Doses tomadas: {totalTomadasHoje}/{totalDoses} (
            {percentualConcluido}
            %)
          </span>

          {totalAlertasEstoque > 0 && (
            <button
              type="button"
              onClick={abrirAlertasEstoque}
              style={{
                fontSize: "12px",
                fontWeight: 700,
                backgroundColor: modoNoturno ? "#451a03" : "#fef3c7",
                color: modoNoturno ? "#fde68a" : "#92400e",
                border: "1px solid #d97706",
                padding: "5px 10px",
                borderRadius: "6px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Estoque baixo: {totalAlertasEstoque}
            </button>
          )}
        </div>

        <nav
          aria-label="Navegação principal"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            flexWrap: "wrap",
          }}
        >
          {itensMenu.map((item) => {
            const ativo = abaAtiva === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAbaAtiva(item.id)}
                style={{
                  padding: "8px 13px",
                  fontSize: "14px",
                  fontWeight: 700,
                  borderRadius: "6px",
                  border: ativo
                    ? `1px solid ${tema.primariaBotao}`
                    : "1px solid transparent",
                  backgroundColor: ativo ? tema.primariaBotao : "transparent",
                  color: ativo ? "#ffffff" : tema.corNavbar,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>{item.label}</span>
                {item.badge != null && (
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: "999px",
                      backgroundColor: ativo ? "#ffffff" : "#d97706",
                      color: ativo ? tema.primariaBotao : "#ffffff",
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div
          style={{
            display: "flex",
            gap: "8px",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={alternarModoNoturno}
            title="Alternar tema claro ou noturno"
            style={estiloBotaoNavbar}
          >
            {modoNoturno ? "☀️ Modo Claro" : "🌙 Modo Noturno"}
          </button>
          <button
            type="button"
            style={estiloBotaoNavbar}
            onClick={onAbrirVinculos}
          >
            Vínculos ({totalVinculos})
          </button>
          <button
            type="button"
            style={estiloBotaoNavbar}
            onClick={() => void carregarDados(false)}
            disabled={carregando}
          >
            Atualizar
          </button>
          <button type="button" style={estiloBotaoNavbar} onClick={onSair}>
            Sair
          </button>
        </div>
      </header>

      {(erro || aviso) && (
        <div style={{ padding: "16px 28px 0" }}>
          {erro && (
            <div className="alerta-erro" style={{ margin: 0 }}>
              {erro}
            </div>
          )}
          {aviso && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "8px",
                backgroundColor: tema.avisoBg,
                border: `1px solid ${tema.avisoBorda}`,
                color: tema.avisoTexto,
                fontSize: "14px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <span>{aviso}</span>
              {ultimoTomado && (
                <button
                  type="button"
                  onClick={() => void handleDesfazerTomado(ultimoTomado)}
                  style={{
                    width: "auto",
                    minWidth: "fit-content",
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                    backgroundColor: tema.fundoCard,
                    color: tema.avisoTexto,
                    border: `1px solid ${tema.avisoBorda}`,
                    borderRadius: "6px",
                    padding: "5px 14px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Desfazer
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {abaAtiva === "HOME" && (
        <main
          style={{
            flex: 1,
            width: "100%",
            boxSizing: "border-box",
            padding: "20px 28px 32px",
            display: "grid",
            gridTemplateColumns: "minmax(320px, 380px) 1fr",
            gap: "24px",
            alignItems: "start",
          }}
        >
          <aside
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "20px",
              }}
            >
              <h2
                style={{
                  margin: "0 0 14px",
                  fontSize: "16px",
                  color: tema.primaria,
                  borderBottom: `1px solid ${tema.bordaSuave}`,
                  paddingBottom: "8px",
                }}
              >
                Novo Remédio
              </h2>

              {erroForm && (
                <div
                  className="alerta-erro"
                  style={{
                    marginBottom: "12px",
                    fontSize: "13px",
                    padding: "8px 10px",
                  }}
                >
                  {erroForm}
                </div>
              )}

              <form onSubmit={handleSalvarNovoRemedio}>
                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="nome-remedio"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Nome do medicamento
                  </label>
                  <input
                    id="nome-remedio"
                    type="text"
                    placeholder="Ex: Losartana"
                    value={nomeRemedio}
                    onChange={(e) => setNomeRemedio(e.target.value)}
                    style={estiloInput}
                    required
                  />
                </div>

                <div style={{ marginBottom: "12px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 600,
                      marginBottom: "6px",
                      color: tema.textoPrincipal,
                    }}
                  >
                    Tipo de medida
                  </label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px",
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        margin: 0,
                        padding: "8px",
                        fontSize: "13px",
                        fontWeight: 600,
                        borderRadius: "8px",
                        border: `1px solid ${
                          usarComprimidos ? tema.primariaBotao : tema.borda
                        }`,
                        backgroundColor: usarComprimidos
                          ? tema.primariaBotao
                          : tema.btnSecundarioBg,
                        color: usarComprimidos
                          ? "#ffffff"
                          : tema.btnSecundarioTexto,
                        cursor: "pointer",
                      }}
                      onClick={() => {
                        setUsarComprimidos(true);
                        setMedidaRaw("");
                      }}
                    >
                      Comprimidos
                    </button>
                    <button
                      type="button"
                      style={{
                        margin: 0,
                        padding: "8px",
                        fontSize: "13px",
                        fontWeight: 600,
                        borderRadius: "8px",
                        border: `1px solid ${
                          !usarComprimidos ? tema.primariaBotao : tema.borda
                        }`,
                        backgroundColor: !usarComprimidos
                          ? tema.primariaBotao
                          : tema.btnSecundarioBg,
                        color: !usarComprimidos
                          ? "#ffffff"
                          : tema.btnSecundarioTexto,
                        cursor: "pointer",
                      }}
                      onClick={() => {
                        setUsarComprimidos(false);
                        setMedidaRaw("");
                      }}
                    >
                      Dose (mg)
                    </button>
                  </div>
                </div>

                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="medida-remedio"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    {usarComprimidos
                      ? "Quantidade de comprimidos (somente números)"
                      : "Dose em mg (somente números)"}
                  </label>
                  <input
                    id="medida-remedio"
                    type="text"
                    inputMode="decimal"
                    placeholder={usarComprimidos ? "Ex: 1 ou 0.5" : "Ex: 50"}
                    value={medidaRaw}
                    onChange={(e) =>
                      handleMedidaChange(e.target.value, setMedidaRaw)
                    }
                    style={estiloInput}
                    required
                  />
                </div>

                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="horario-remedio"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Horário da dose
                  </label>
                  <input
                    id="horario-remedio"
                    type="time"
                    value={horarioNovo}
                    onChange={(e) => setHorarioNovo(e.target.value)}
                    style={estiloInput}
                    required
                  />
                </div>

                <div className="campo-grupo" style={{ marginBottom: "16px" }}>
                  <label
                    htmlFor="estoque-inicial-remedio"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Quantidade em estoque (opcional)
                  </label>
                  <input
                    id="estoque-inicial-remedio"
                    type="text"
                    inputMode="numeric"
                    placeholder="Ex: 30 (desconta ao marcar TOMADO)"
                    value={estoqueInicialRaw}
                    onChange={(e) =>
                      handleInteiroChange(e.target.value, setEstoqueInicialRaw)
                    }
                    style={estiloInput}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primario"
                  style={{
                    margin: 0,
                    padding: "10px 16px",
                    fontSize: "14px",
                    backgroundColor: tema.primariaBotao,
                  }}
                  disabled={salvandoNovo}
                >
                  {salvandoNovo ? "Salvando..." : "+ Salvar Remédio"}
                </button>
              </form>
            </section>

            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "16px 20px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "8px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: tema.primaria,
                  }}
                >
                  Notificações e Alarmes Próprios
                </h3>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    backgroundColor: alarmesAtivos
                      ? tema.avisoBg
                      : tema.fundoCardInterno,
                    color: alarmesAtivos
                      ? tema.avisoTexto
                      : tema.textoSecundario,
                    border: `1px solid ${
                      alarmesAtivos ? tema.avisoBorda : tema.borda
                    }`,
                  }}
                >
                  {alarmesAtivos ? "Ativo (2 toques)" : "Desativado"}
                </span>
              </div>

              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: "12px",
                  color: tema.textoSecundario,
                  lineHeight: 1.5,
                }}
              >
                Toca alerta sonoro reforçado e visual{" "}
                <strong>5 minutos antes</strong> e no{" "}
                <strong>horário exato</strong> de cada dose ativa.
              </p>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  onClick={alternarAlarmesProprios}
                  style={{
                    flex: 1,
                    padding: "7px 10px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: `1px solid ${
                      alarmesAtivos ? tema.primariaBotao : tema.borda
                    }`,
                    backgroundColor: alarmesAtivos
                      ? tema.primariaBotao
                      : tema.btnSecundarioBg,
                    color: alarmesAtivos ? "#ffffff" : tema.btnSecundarioTexto,
                    cursor: "pointer",
                  }}
                >
                  {alarmesAtivos ? "Desativar Alarmes" : "Ativar Alarmes"}
                </button>

                <button
                  type="button"
                  onClick={testarAlarmeAgora}
                  style={{
                    padding: "7px 10px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: `1px solid ${tema.borda}`,
                    backgroundColor: tema.btnSecundarioBg,
                    color: tema.btnSecundarioTexto,
                    cursor: "pointer",
                  }}
                >
                  Testar Alarme
                </button>
              </div>

              {permissaoNotificacao === "default" && (
                <button
                  type="button"
                  onClick={() => void solicitarPermissaoNotificacao()}
                  style={{
                    marginTop: "8px",
                    width: "100%",
                    padding: "6px 10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    borderRadius: "6px",
                    border: `1px dashed ${tema.primaria}`,
                    backgroundColor: "transparent",
                    color: tema.primaria,
                    cursor: "pointer",
                  }}
                >
                  Permitir pop-up de notificação do navegador
                </button>
              )}
            </section>

            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "16px 20px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "8px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: tema.primaria,
                  }}
                >
                  Google Agenda
                </h3>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    backgroundColor: googleToken.trim()
                      ? tema.avisoBg
                      : tema.fundoCardInterno,
                    color: googleToken.trim()
                      ? tema.avisoTexto
                      : tema.textoSecundario,
                    border: `1px solid ${
                      googleToken.trim() ? tema.avisoBorda : tema.borda
                    }`,
                  }}
                >
                  {googleToken.trim() ? "Conectado ✓" : "Não conectado"}
                </span>
              </div>

              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: tema.primaria,
                  marginBottom: "6px",
                }}
              >
                Sincronização: {rotuloSincronizacaoAgenda}
              </div>

              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: "12px",
                  color: tema.textoSecundario,
                  lineHeight: 1.5,
                }}
              >
                {googleToken.trim()
                  ? `Novos remédios e adiamentos de ${rotuloSincronizacaoAgenda} serão sincronizados via X-Google-Token.`
                  : `Conecte a conta Google para sincronizar ${rotuloSincronizacaoAgenda} automaticamente.`}
              </p>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => void handleConectarGoogleAgenda()}
                  disabled={conectandoGoogle}
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: `1px solid ${tema.primariaBotao}`,
                    backgroundColor: tema.primariaBotao,
                    color: "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  {conectandoGoogle
                    ? "Conectando..."
                    : googleToken.trim()
                      ? "Reconectar Google Agenda"
                      : "Conectar Google Agenda"}
                </button>

                {googleToken.trim() && (
                  <button
                    type="button"
                    onClick={handleDesconectarGoogleAgenda}
                    style={{
                      padding: "8px 10px",
                      fontSize: "12px",
                      fontWeight: 700,
                      borderRadius: "6px",
                      border: `1px solid ${tema.borda}`,
                      backgroundColor: tema.btnSecundarioBg,
                      color: tema.btnSecundarioTexto,
                      cursor: "pointer",
                    }}
                  >
                    Desconectar
                  </button>
                )}
              </div>
            </section>
          </aside>

          <div
            style={{ display: "flex", flexDirection: "column", gap: "20px" }}
          >
            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "16px 20px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "20px",
                alignItems: "center",
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: tema.textoSecundario,
                    marginBottom: "6px",
                  }}
                >
                  <span>Progresso de hoje</span>
                  <span>
                    {totalTomadasHoje} de {totalDoses} doses (
                    {percentualConcluido}%)
                  </span>
                </div>
                <div
                  style={{
                    height: "10px",
                    width: "100%",
                    backgroundColor: tema.trilhoProgresso,
                    borderRadius: "999px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${percentualConcluido}%`,
                      backgroundColor: tema.primariaBotao,
                      transition: "width 0.25s ease",
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  borderLeft: `1px solid ${tema.bordaSuave}`,
                  paddingLeft: "20px",
                }}
              >
                <div style={{ fontSize: "12px", color: tema.textoSecundario }}>
                  Próxima dose programada
                </div>
                {proximaDose ? (
                  <div
                    style={{
                      fontSize: "15px",
                      fontWeight: 700,
                      color: tema.primaria,
                      marginTop: "2px",
                    }}
                  >
                    {proximaDose.horario} • {proximaDose.nomeMedicamento} (
                    {proximaDose.medida})
                    {alarmesAtivos && (
                      <span
                        style={{
                          display: "block",
                          fontSize: "12px",
                          fontWeight: 500,
                          color: tema.textoSecundario,
                          marginTop: "2px",
                        }}
                      >
                        Alarmes:{" "}
                        {proximaDose.horarioPreAviso ??
                          adicionarMinutos(proximaDose.horario, -5)}{" "}
                        e {proximaDose.horario}
                      </span>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: 600,
                      color: modoNoturno ? "#34d399" : "#15803d",
                      marginTop: "2px",
                    }}
                  >
                    Nenhuma dose pendente no momento!
                  </div>
                )}
              </div>
            </section>

            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "20px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  borderBottom: `1px solid ${tema.bordaSuave}`,
                  paddingBottom: "12px",
                  marginBottom: "16px",
                }}
              >
                <h2
                  style={{ margin: 0, fontSize: "16px", color: tema.primaria }}
                >
                  Doses Ativas ({dosesAtivasFiltradas.length})
                </h2>

                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="text"
                    placeholder="Buscar remédio ou horário..."
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    style={{
                      padding: "6px 10px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: `1px solid ${tema.borda}`,
                      backgroundColor: tema.inputBg,
                      color: tema.inputTexto,
                      width: "200px",
                    }}
                  />

                  {(["TODOS", "PENDENTE", "ADIADO"] as const).map(
                    (statusOpt) => (
                      <button
                        key={statusOpt}
                        type="button"
                        onClick={() => setFiltroStatus(statusOpt)}
                        style={{
                          padding: "6px 10px",
                          fontSize: "12px",
                          fontWeight: 600,
                          borderRadius: "6px",
                          border:
                            filtroStatus === statusOpt
                              ? `1px solid ${tema.primariaBotao}`
                              : `1px solid ${tema.borda}`,
                          backgroundColor:
                            filtroStatus === statusOpt
                              ? tema.primariaBotao
                              : tema.btnSecundarioBg,
                          color:
                            filtroStatus === statusOpt
                              ? "#ffffff"
                              : tema.btnSecundarioTexto,
                          cursor: "pointer",
                        }}
                      >
                        {statusOpt === "TODOS"
                          ? "Todos"
                          : statusOpt === "PENDENTE"
                            ? "Pendentes"
                            : "Adiados"}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {carregando ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: tema.textoSecundario,
                  }}
                >
                  Carregando medicações...
                </p>
              ) : dosesAtivasFiltradas.length === 0 ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: tema.textoSecundario,
                  }}
                >
                  {dosesAtivas.length === 0
                    ? "Nenhuma dose pendente ou adiada no momento."
                    : "Nenhum medicamento encontrado para o filtro selecionado."}
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(300px, 1fr))",
                    gap: "14px",
                  }}
                >
                  {dosesAtivasFiltradas.map((item) => {
                    const adiado = item.status === "ADIADO";
                    const itemEstoque = estoque.find(
                      (e) =>
                        e.nome.trim().toLowerCase() ===
                        item.nomeMedicamento.trim().toLowerCase(),
                    );
                    const horaPreCard =
                      item.horarioPreAviso ??
                      (item.horario !== "--:--"
                        ? adicionarMinutos(item.horario, -5)
                        : "--:--");

                    return (
                      <div
                        key={item.chave}
                        style={{
                          border: adiado
                            ? `1px solid ${tema.bordaAdiado}`
                            : `1px solid ${tema.borda}`,
                          backgroundColor: adiado
                            ? tema.fundoAdiado
                            : tema.fundoCardInterno,
                          borderRadius: "8px",
                          padding: "14px",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              marginBottom: "6px",
                            }}
                          >
                            <span
                              style={{
                                fontSize: "16px",
                                fontWeight: 700,
                                color: adiado
                                  ? modoNoturno
                                    ? "#fbbf24"
                                    : "#b45309"
                                  : tema.primaria,
                              }}
                            >
                              {item.horario}
                            </span>
                            <div
                              style={{
                                display: "flex",
                                gap: "6px",
                                alignItems: "center",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: "4px",
                                  backgroundColor: adiado
                                    ? modoNoturno
                                      ? "#78350f"
                                      : "#fef3c7"
                                    : modoNoturno
                                      ? "#081d45"
                                      : "#e2e8f0",
                                  color: adiado
                                    ? modoNoturno
                                      ? "#fde68a"
                                      : "#92400e"
                                    : tema.textoSecundario,
                                }}
                              >
                                {item.status}
                              </span>
                              <button
                                type="button"
                                title="Editar medicamento"
                                onClick={() => abrirModalEdicao(item)}
                                style={{
                                  padding: "2px 7px",
                                  fontSize: "11px",
                                  borderRadius: "4px",
                                  border: `1px solid ${tema.borda}`,
                                  backgroundColor: tema.btnSecundarioBg,
                                  color: tema.btnSecundarioTexto,
                                  cursor: "pointer",
                                }}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                title="Remover medicamento"
                                onClick={() => setItemExcluindo(item)}
                                style={{
                                  padding: "2px 7px",
                                  fontSize: "11px",
                                  borderRadius: "4px",
                                  border: modoNoturno
                                    ? "1px solid #7f1d1d"
                                    : "1px solid #fecaca",
                                  backgroundColor: modoNoturno
                                    ? "#450a0a"
                                    : "#fef2f2",
                                  color: modoNoturno ? "#fca5a5" : "#b91c1c",
                                  cursor: "pointer",
                                }}
                              >
                                Remover
                              </button>
                            </div>
                          </div>

                          <div
                            style={{
                              fontSize: "15px",
                              fontWeight: 700,
                              color: tema.textoPrincipal,
                            }}
                          >
                            {item.nomeMedicamento}
                          </div>
                          <div
                            style={{
                              fontSize: "13px",
                              color: tema.textoSecundario,
                            }}
                          >
                            Medida: {item.medida}
                            {itemEstoque
                              ? ` • Estoque: ${itemEstoque.quantidadeTotal} un.`
                              : ""}
                          </div>
                          {alarmesAtivos && item.horario !== "--:--" && (
                            <div
                              style={{
                                fontSize: "11px",
                                color: tema.textoSecundario,
                                marginTop: "4px",
                              }}
                            >
                              🔔 Alarmes: {horaPreCard} e {item.horario}
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                            marginTop: "4px",
                          }}
                        >
                          <button
                            type="button"
                            className="btn-primario"
                            style={{
                              margin: 0,
                              padding: "7px 12px",
                              fontSize: "13px",
                              backgroundColor: tema.primariaBotao,
                            }}
                            onClick={() => void handleMarcarTomado(item)}
                          >
                            TOMADO
                          </button>

                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "repeat(4, 1fr)",
                              gap: "4px",
                            }}
                          >
                            <button
                              type="button"
                              style={{
                                margin: 0,
                                padding: "5px 4px",
                                fontSize: "12px",
                                borderRadius: "6px",
                                border: `1px solid ${tema.borda}`,
                                backgroundColor: tema.btnSecundarioBg,
                                color: tema.btnSecundarioTexto,
                                cursor: "pointer",
                              }}
                              onClick={() =>
                                void aplicarAdiar(
                                  item,
                                  adicionarMinutos(item.horario, 15),
                                  "+15 min",
                                )
                              }
                            >
                              +15m
                            </button>
                            <button
                              type="button"
                              style={{
                                margin: 0,
                                padding: "5px 4px",
                                fontSize: "12px",
                                borderRadius: "6px",
                                border: `1px solid ${tema.borda}`,
                                backgroundColor: tema.btnSecundarioBg,
                                color: tema.btnSecundarioTexto,
                                cursor: "pointer",
                              }}
                              onClick={() =>
                                void aplicarAdiar(
                                  item,
                                  adicionarMinutos(item.horario, 30),
                                  "+30 min",
                                )
                              }
                            >
                              +30m
                            </button>
                            <button
                              type="button"
                              style={{
                                margin: 0,
                                padding: "5px 4px",
                                fontSize: "12px",
                                borderRadius: "6px",
                                border: `1px solid ${tema.borda}`,
                                backgroundColor: tema.btnSecundarioBg,
                                color: tema.btnSecundarioTexto,
                                cursor: "pointer",
                              }}
                              onClick={() =>
                                void aplicarAdiar(
                                  item,
                                  adicionarMinutos(item.horario, 60),
                                  "+1h",
                                )
                              }
                            >
                              +1h
                            </button>
                            <button
                              type="button"
                              style={{
                                margin: 0,
                                padding: "5px 4px",
                                fontSize: "12px",
                                borderRadius: "6px",
                                border: `1px solid ${tema.borda}`,
                                backgroundColor: tema.btnSecundarioBg,
                                color: tema.btnSecundarioTexto,
                                cursor: "pointer",
                              }}
                              onClick={() => {
                                setHoraPersonalizada(item.horario);
                                setItemAdiando(item);
                              }}
                            >
                              Hora
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {abaAtiva === "HISTORICO" && (
        <main style={{ flex: 1, padding: "24px 28px" }}>
          <HistoricoConsumoPanel
            history={moduloCuidado.history}
            tema={tema}
            onVoltarInicio={() => setAbaAtiva("HOME")}
          />
        </main>
      )}

      {abaAtiva === "MEDICACOES" && (
        <main
          style={{
            flex: 1,
            width: "100%",
            boxSizing: "border-box",
            padding: "24px 28px 36px",
            display: "grid",
            gridTemplateColumns: "minmax(320px, 380px) 1fr",
            gap: "24px",
            alignItems: "start",
          }}
        >
          <aside>
            <section
              style={{
                backgroundColor: tema.fundoCard,
                border: `1px solid ${tema.borda}`,
                borderRadius: "10px",
                padding: "20px",
              }}
            >
              <h2
                style={{
                  margin: "0 0 12px",
                  fontSize: "16px",
                  color: tema.primaria,
                  borderBottom: `1px solid ${tema.bordaSuave}`,
                  paddingBottom: "8px",
                }}
              >
                Cadastrar / Repor Estoque
              </h2>

              {erroCatalogo && (
                <div
                  className="alerta-erro"
                  style={{
                    marginBottom: "12px",
                    fontSize: "13px",
                    padding: "8px 10px",
                  }}
                >
                  {erroCatalogo}
                </div>
              )}

              <form onSubmit={handleSalvarCatalogoEstoque}>
                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="cat-nome"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Nome do medicamento
                  </label>
                  <input
                    id="cat-nome"
                    type="text"
                    placeholder="Ex: Losartana"
                    value={nomeCatalogo}
                    onChange={(e) => setNomeCatalogo(e.target.value)}
                    style={estiloInput}
                    required
                  />
                </div>

                <div style={{ marginBottom: "12px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 600,
                      marginBottom: "6px",
                      color: tema.textoPrincipal,
                    }}
                  >
                    Unidade da dose
                  </label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px",
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        margin: 0,
                        padding: "8px",
                        fontSize: "13px",
                        fontWeight: 600,
                        borderRadius: "8px",
                        border: `1px solid ${
                          usarComprimidosCatalogo
                            ? tema.primariaBotao
                            : tema.borda
                        }`,
                        backgroundColor: usarComprimidosCatalogo
                          ? tema.primariaBotao
                          : tema.btnSecundarioBg,
                        color: usarComprimidosCatalogo
                          ? "#ffffff"
                          : tema.btnSecundarioTexto,
                        cursor: "pointer",
                      }}
                      onClick={() => setUsarComprimidosCatalogo(true)}
                    >
                      Comprimidos
                    </button>
                    <button
                      type="button"
                      style={{
                        margin: 0,
                        padding: "8px",
                        fontSize: "13px",
                        fontWeight: 600,
                        borderRadius: "8px",
                        border: `1px solid ${
                          !usarComprimidosCatalogo
                            ? tema.primariaBotao
                            : tema.borda
                        }`,
                        backgroundColor: !usarComprimidosCatalogo
                          ? tema.primariaBotao
                          : tema.btnSecundarioBg,
                        color: !usarComprimidosCatalogo
                          ? "#ffffff"
                          : tema.btnSecundarioTexto,
                        cursor: "pointer",
                      }}
                      onClick={() => setUsarComprimidosCatalogo(false)}
                    >
                      Dose (mg)
                    </button>
                  </div>
                </div>

                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="cat-medida"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    {usarComprimidosCatalogo
                      ? "Dose padrão (comprimidos)"
                      : "Dose padrão (mg)"}
                  </label>
                  <input
                    id="cat-medida"
                    type="text"
                    inputMode="decimal"
                    placeholder={usarComprimidosCatalogo ? "Ex: 1" : "Ex: 50"}
                    value={medidaCatalogoRaw}
                    onChange={(e) =>
                      handleMedidaChange(e.target.value, setMedidaCatalogoRaw)
                    }
                    style={estiloInput}
                  />
                </div>

                <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                  <label
                    htmlFor="cat-total"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Quantidade disponível em estoque
                  </label>
                  <input
                    id="cat-total"
                    type="text"
                    inputMode="numeric"
                    placeholder="Ex: 30"
                    value={qtdTotalCatalogoRaw}
                    onChange={(e) =>
                      handleInteiroChange(
                        e.target.value,
                        setQtdTotalCatalogoRaw,
                      )
                    }
                    style={estiloInput}
                    required
                  />
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "10px",
                    marginBottom: "12px",
                  }}
                >
                  <div className="campo-grupo" style={{ margin: 0 }}>
                    <label
                      htmlFor="cat-por-dose"
                      style={{ fontSize: "12px", color: tema.textoPrincipal }}
                    >
                      Desconto por dose
                    </label>
                    <input
                      id="cat-por-dose"
                      type="text"
                      inputMode="numeric"
                      value={qtdPorDoseCatalogoRaw}
                      onChange={(e) =>
                        handleInteiroChange(
                          e.target.value,
                          setQtdPorDoseCatalogoRaw,
                        )
                      }
                      style={estiloInput}
                    />
                  </div>

                  <div className="campo-grupo" style={{ margin: 0 }}>
                    <label
                      htmlFor="cat-alerta"
                      style={{ fontSize: "12px", color: tema.textoPrincipal }}
                    >
                      Alerta abaixo de
                    </label>
                    <input
                      id="cat-alerta"
                      type="text"
                      inputMode="numeric"
                      value={limiteAlertaCatalogoRaw}
                      onChange={(e) =>
                        handleInteiroChange(
                          e.target.value,
                          setLimiteAlertaCatalogoRaw,
                        )
                      }
                      style={estiloInput}
                    />
                  </div>
                </div>

                <div className="campo-grupo" style={{ marginBottom: "16px" }}>
                  <label
                    htmlFor="cat-obs"
                    style={{ fontSize: "13px", color: tema.textoPrincipal }}
                  >
                    Observação (opcional)
                  </label>
                  <input
                    id="cat-obs"
                    type="text"
                    placeholder="Ex: Tomar após o café"
                    value={obsCatalogo}
                    onChange={(e) => setObsCatalogo(e.target.value)}
                    style={estiloInput}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primario"
                  style={{
                    margin: 0,
                    padding: "10px 16px",
                    fontSize: "14px",
                    backgroundColor: tema.primariaBotao,
                  }}
                  disabled={salvandoCatalogo}
                >
                  {salvandoCatalogo ? "Salvando..." : "Salvar no Estoque"}
                </button>
              </form>
            </section>
          </aside>

          <section
            ref={listaEstoqueRef}
            style={{
              backgroundColor: tema.fundoCard,
              border: `1px solid ${tema.borda}`,
              borderRadius: "10px",
              padding: "20px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                borderBottom: `1px solid ${tema.bordaSuave}`,
                paddingBottom: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: "18px",
                    color: tema.primaria,
                  }}
                >
                  Catálogo e Estoque de Medicações ({estoqueFiltrado.length})
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "13px",
                    color: tema.textoSecundario,
                  }}
                >
                  O estoque é descontado automaticamente quando uma dose é
                  marcada como TOMADO.
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <input
                  type="text"
                  placeholder="Buscar medicamento..."
                  value={buscaEstoque}
                  onChange={(e) => setBuscaEstoque(e.target.value)}
                  style={{
                    padding: "6px 10px",
                    fontSize: "13px",
                    borderRadius: "6px",
                    border: `1px solid ${tema.borda}`,
                    backgroundColor: tema.inputBg,
                    color: tema.inputTexto,
                    width: "190px",
                  }}
                />
                <button
                  type="button"
                  onClick={alternarFiltroAlertasEstoque}
                  style={{
                    padding: "6px 10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    borderRadius: "6px",
                    border: apenasAlertasEstoque
                      ? "1px solid #d97706"
                      : `1px solid ${tema.borda}`,
                    backgroundColor: apenasAlertasEstoque
                      ? "#d97706"
                      : tema.btnSecundarioBg,
                    color: apenasAlertasEstoque
                      ? "#ffffff"
                      : tema.btnSecundarioTexto,
                    cursor: "pointer",
                  }}
                >
                  Alertas ({totalAlertasEstoque})
                </button>
                <button
                  type="button"
                  style={estiloBotaoSecundario}
                  onClick={() => setAbaAtiva("HOME")}
                >
                  Voltar para Doses Ativas
                </button>
              </div>
            </div>

            {apenasAlertasEstoque && (
              <div
                style={{
                  marginBottom: "16px",
                  padding: "14px 16px",
                  borderRadius: "8px",
                  border: "1px solid #d97706",
                  backgroundColor: tema.fundoAdiado,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                    marginBottom: itensEmAlertaEstoque.length > 0 ? "10px" : 0,
                  }}
                >
                  <strong
                    style={{
                      fontSize: "14px",
                      color: modoNoturno ? "#fde68a" : "#92400e",
                    }}
                  >
                    {itensEmAlertaEstoque.length > 0
                      ? `Medicações em alerta de estoque (${itensEmAlertaEstoque.length}):`
                      : "Nenhuma medicação com estoque baixo no momento."}
                  </strong>

                  <button
                    type="button"
                    onClick={() => setApenasAlertasEstoque(false)}
                    style={{
                      padding: "4px 10px",
                      fontSize: "12px",
                      fontWeight: 700,
                      borderRadius: "6px",
                      border: "1px solid #d97706",
                      backgroundColor: tema.fundoCard,
                      color: modoNoturno ? "#fde68a" : "#92400e",
                      cursor: "pointer",
                    }}
                  >
                    Mostrar todos ({estoque.length})
                  </button>
                </div>

                {itensEmAlertaEstoque.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {itensEmAlertaEstoque.map((alertaItem) => (
                      <div
                        key={`alerta_${alertaItem.id}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "8px",
                          padding: "8px 12px",
                          borderRadius: "6px",
                          backgroundColor: tema.fundoCard,
                          border: `1px solid ${tema.borda}`,
                        }}
                      >
                        <div style={{ fontSize: "13px" }}>
                          <strong>{alertaItem.nome}</strong> (
                          {alertaItem.dosagem}) —{" "}
                          <span
                            style={{
                              fontWeight: 700,
                              color:
                                alertaItem.quantidadeTotal === 0
                                  ? "#dc2626"
                                  : "#d97706",
                            }}
                          >
                            {alertaItem.quantidadeTotal === 0
                              ? "Esgotado (0 un.)"
                              : `${alertaItem.quantidadeTotal} restante(s)`}
                          </span>{" "}
                          (alerta ≤ {alertaItem.limiteAlertaBaixo})
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleAjustarEstoqueRapido(alertaItem, 10)
                          }
                          style={{
                            padding: "5px 10px",
                            fontSize: "12px",
                            fontWeight: 700,
                            borderRadius: "6px",
                            border: `1px solid ${tema.primariaBotao}`,
                            backgroundColor: tema.primariaBotao,
                            color: "#ffffff",
                            cursor: "pointer",
                          }}
                        >
                          +10 Repor
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {estoqueFiltrado.length === 0 ? (
              <p
                style={{
                  margin: 0,
                  fontSize: "14px",
                  color: tema.textoSecundario,
                }}
              >
                {estoque.length === 0
                  ? "Nenhum medicamento cadastrado no estoque ainda. Use o formulário ao lado ou informe a quantidade ao criar um novo remédio."
                  : "Nenhum medicamento encontrado para o filtro atual."}
              </p>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                  gap: "14px",
                }}
              >
                {estoqueFiltrado.map((item) => {
                  const esgotado = item.quantidadeTotal === 0;
                  const baixo = ehEstoqueBaixo(item);

                  return (
                    <div
                      key={item.id}
                      style={{
                        border: baixo
                          ? "1px solid #d97706"
                          : `1px solid ${tema.borda}`,
                        backgroundColor: baixo
                          ? tema.fundoAdiado
                          : tema.fundoCardInterno,
                        borderRadius: "8px",
                        padding: "14px",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "8px",
                            marginBottom: "6px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: "4px",
                              backgroundColor: esgotado
                                ? modoNoturno
                                  ? "#7f1d1d"
                                  : "#fee2e2"
                                : baixo
                                  ? modoNoturno
                                    ? "#78350f"
                                    : "#fef3c7"
                                  : tema.badgeBg,
                              color: esgotado
                                ? modoNoturno
                                  ? "#fca5a5"
                                  : "#b91c1c"
                                : baixo
                                  ? modoNoturno
                                    ? "#fde68a"
                                    : "#92400e"
                                  : tema.badgeTexto,
                            }}
                          >
                            {esgotado
                              ? "ESGOTADO"
                              : baixo
                                ? "ESTOQUE BAIXO"
                                : "NORMAL"}
                          </span>

                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              onClick={() => abrirModalEditarEstoque(item)}
                              style={{
                                padding: "2px 7px",
                                fontSize: "11px",
                                borderRadius: "4px",
                                border: `1px solid ${tema.borda}`,
                                backgroundColor: tema.btnSecundarioBg,
                                color: tema.btnSecundarioTexto,
                                cursor: "pointer",
                              }}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoverItemEstoque(item)}
                              style={{
                                padding: "2px 7px",
                                fontSize: "11px",
                                borderRadius: "4px",
                                border: modoNoturno
                                  ? "1px solid #7f1d1d"
                                  : "1px solid #fecaca",
                                backgroundColor: modoNoturno
                                  ? "#450a0a"
                                  : "#fef2f2",
                                color: modoNoturno ? "#fca5a5" : "#b91c1c",
                                cursor: "pointer",
                              }}
                            >
                              Excluir
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: "16px",
                            fontWeight: 700,
                            color: tema.textoPrincipal,
                          }}
                        >
                          {item.nome}
                        </div>
                        <div
                          style={{
                            fontSize: "13px",
                            color: tema.textoSecundario,
                            marginTop: "2px",
                          }}
                        >
                          Dose: {item.dosagem} • Desconta{" "}
                          {item.quantidadePorDose}
                          /dose
                        </div>
                        <div
                          style={{
                            fontSize: "15px",
                            fontWeight: 700,
                            color: tema.primaria,
                            marginTop: "8px",
                          }}
                        >
                          Disponível: {item.quantidadeTotal} unidade(s)
                        </div>
                        {item.observacao && (
                          <div
                            style={{
                              fontSize: "12px",
                              color: tema.textoSecundario,
                              marginTop: "4px",
                            }}
                          >
                            {item.observacao}
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr 1fr",
                          gap: "6px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleAjustarEstoqueRapido(item, -1)}
                          style={{
                            padding: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            borderRadius: "6px",
                            border: `1px solid ${tema.borda}`,
                            backgroundColor: tema.btnSecundarioBg,
                            color: tema.btnSecundarioTexto,
                            cursor: "pointer",
                          }}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAjustarEstoqueRapido(item, 1)}
                          style={{
                            padding: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            borderRadius: "6px",
                            border: `1px solid ${tema.borda}`,
                            backgroundColor: tema.btnSecundarioBg,
                            color: tema.btnSecundarioTexto,
                            cursor: "pointer",
                          }}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAjustarEstoqueRapido(item, 10)}
                          style={{
                            padding: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            borderRadius: "6px",
                            border: `1px solid ${tema.primariaBotao}`,
                            backgroundColor: tema.primariaBotao,
                            color: "#ffffff",
                            cursor: "pointer",
                          }}
                        >
                          +10 Repor
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      )}

      {abaAtiva === "PESQUISA" && (
        <main style={{ flex: 1, padding: "24px 28px" }}>
          <PesquisaIaPanel
            tema={tema}
            medicamentosAtivosUsuario={dosesAtivas.map(
              (d) => d.nomeMedicamento,
            )}
            onVoltarInicio={() => setAbaAtiva("HOME")}
          />
        </main>
      )}

      {abaAtiva === "SOBRE_NOS" && (
        <main style={{ flex: 1, padding: "24px 28px" }}>
          <section
            style={{
              backgroundColor: tema.fundoCard,
              border: `1px solid ${tema.borda}`,
              borderRadius: "10px",
              padding: "24px",
              maxWidth: "820px",
            }}
          >
            <h2
              style={{
                margin: "0 0 10px",
                fontSize: "18px",
                color: tema.primaria,
              }}
            >
              Sobre o CuidaMed 50+
            </h2>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: "14px",
                color: tema.textoPrincipal,
                lineHeight: 1.6,
              }}
            >
              O <strong>CuidaMed 50+</strong> é uma plataforma integrada (Web e
              Mobile) desenvolvida para auxiliar pessoas com 50 anos ou mais e
              seus familiares/cuidadores no acompanhamento seguro de
              medicamentos, horários e histórico de saúde.
            </p>
            <p
              style={{
                margin: "0 0 16px",
                fontSize: "14px",
                color: tema.textoSecundario,
                lineHeight: 1.6,
              }}
            >
              Projeto desenvolvido para o{" "}
              <strong>1º MVP Tópicos Integradores — Silver Economy</strong>{" "}
              (Análise e Desenvolvimento de Sistemas — UNINASSAU Aracaju) pela
              equipe: Renato Teles, Jason, Anderson Felipe, Vitor e Carlos
              Bispo.
            </p>
            <button
              type="button"
              className="btn-primario"
              style={{
                width: "auto",
                padding: "8px 16px",
                fontSize: "14px",
                backgroundColor: tema.primariaBotao,
              }}
              onClick={() => setAbaAtiva("HOME")}
            >
              Voltar para o Início
            </button>
          </section>
        </main>
      )}

      {abaAtiva === "FALE_CONOSCO" && (
        <main style={{ flex: 1, padding: "24px 28px" }}>
          <SuporteFaqPanel
            ticket={moduloCuidado.supportTicket}
            tema={tema}
            onSaveTicket={(t) => void handleSaveSupportTicket(t)}
          />
        </main>
      )}

      {alarmeNaTela && (
        <div
          role="alertdialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(2, 19, 48, 0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 60,
          }}
        >
          <div
            style={{
              backgroundColor: tema.fundoCard,
              borderRadius: "12px",
              border: "2px solid #f59e0b",
              padding: "24px",
              width: "100%",
              maxWidth: "420px",
              boxShadow: "0 20px 45px rgba(0,0,0,0.35)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
              }}
            >
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  padding: "4px 10px",
                  borderRadius: "999px",
                  backgroundColor: "#fef3c7",
                  color: "#92400e",
                }}
              >
                {alarmeNaTela.tipo === "PRE_5MIN"
                  ? "🔔 LEMBRETE • FALTAM 5 MINUTOS"
                  : "⏰ HORA DO MEDICAMENTO"}
              </span>
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: tema.textoSecundario,
                }}
              >
                {alarmeNaTela.item.horario}
              </span>
            </div>

            <h3
              style={{
                margin: "0 0 6px",
                fontSize: "20px",
                color: tema.textoPrincipal,
              }}
            >
              {alarmeNaTela.item.nomeMedicamento}
            </h3>
            <p
              style={{
                margin: "0 0 18px",
                fontSize: "14px",
                color: tema.textoSecundario,
              }}
            >
              Medida programada: <strong>{alarmeNaTela.item.medida}</strong>
            </p>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {alarmeNaTela.item.chave !== "teste_alarme" && (
                <>
                  <button
                    type="button"
                    className="btn-primario"
                    style={{
                      margin: 0,
                      padding: "10px 16px",
                      fontSize: "14px",
                      backgroundColor: tema.primariaBotao,
                    }}
                    onClick={() => void handleMarcarTomado(alarmeNaTela.item)}
                  >
                    ✓ Confirmar TOMADO agora
                  </button>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px",
                    }}
                  >
                    <button
                      type="button"
                      style={estiloBotaoSecundario}
                      onClick={() =>
                        void aplicarAdiar(
                          alarmeNaTela.item,
                          adicionarMinutos(alarmeNaTela.item.horario, 15),
                          "+15 min",
                        )
                      }
                    >
                      Adiar +15 min
                    </button>
                    <button
                      type="button"
                      style={estiloBotaoSecundario}
                      onClick={() =>
                        void aplicarAdiar(
                          alarmeNaTela.item,
                          adicionarMinutos(alarmeNaTela.item.horario, 30),
                          "+30 min",
                        )
                      }
                    >
                      Adiar +30 min
                    </button>
                  </div>
                </>
              )}

              <button
                type="button"
                style={{
                  ...estiloBotaoSecundario,
                  width: "100%",
                  textAlign: "center",
                }}
                onClick={() => setAlarmeNaTela(null)}
              >
                Dispensar Alarme
              </button>
            </div>
          </div>
        </div>
      )}

      {itemEstoqueEditando && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(2, 19, 48, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 50,
          }}
        >
          <div
            style={{
              backgroundColor: tema.fundoCard,
              borderRadius: "10px",
              border: `1px solid ${tema.borda}`,
              padding: "20px",
              width: "100%",
              maxWidth: "400px",
            }}
          >
            <h3
              style={{
                margin: "0 0 12px",
                fontSize: "16px",
                color: tema.primaria,
              }}
            >
              Editar Estoque • {itemEstoqueEditando.nome}
            </h3>

            <form onSubmit={handleSalvarEdicaoEstoque}>
              <div className="campo-grupo" style={{ marginBottom: "10px" }}>
                <label
                  htmlFor="edit-est-nome"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  Nome
                </label>
                <input
                  id="edit-est-nome"
                  type="text"
                  value={editEstNome}
                  onChange={(e) => setEditEstNome(e.target.value)}
                  style={estiloInput}
                  required
                />
              </div>

              <div className="campo-grupo" style={{ marginBottom: "10px" }}>
                <label
                  htmlFor="edit-est-dosagem"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  Dose
                </label>
                <input
                  id="edit-est-dosagem"
                  type="text"
                  value={editEstDosagem}
                  onChange={(e) => setEditEstDosagem(e.target.value)}
                  style={estiloInput}
                  required
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "8px",
                  marginBottom: "10px",
                }}
              >
                <div className="campo-grupo" style={{ margin: 0 }}>
                  <label
                    htmlFor="edit-est-total"
                    style={{ fontSize: "12px", color: tema.textoPrincipal }}
                  >
                    Estoque
                  </label>
                  <input
                    id="edit-est-total"
                    type="text"
                    inputMode="numeric"
                    value={editEstTotal}
                    onChange={(e) =>
                      handleInteiroChange(e.target.value, setEditEstTotal)
                    }
                    style={estiloInput}
                  />
                </div>
                <div className="campo-grupo" style={{ margin: 0 }}>
                  <label
                    htmlFor="edit-est-dose"
                    style={{ fontSize: "12px", color: tema.textoPrincipal }}
                  >
                    Por dose
                  </label>
                  <input
                    id="edit-est-dose"
                    type="text"
                    inputMode="numeric"
                    value={editEstPorDose}
                    onChange={(e) =>
                      handleInteiroChange(e.target.value, setEditEstPorDose)
                    }
                    style={estiloInput}
                  />
                </div>
                <div className="campo-grupo" style={{ margin: 0 }}>
                  <label
                    htmlFor="edit-est-limite"
                    style={{ fontSize: "12px", color: tema.textoPrincipal }}
                  >
                    Alerta
                  </label>
                  <input
                    id="edit-est-limite"
                    type="text"
                    inputMode="numeric"
                    value={editEstLimite}
                    onChange={(e) =>
                      handleInteiroChange(e.target.value, setEditEstLimite)
                    }
                    style={estiloInput}
                  />
                </div>
              </div>

              <div className="campo-grupo" style={{ marginBottom: "16px" }}>
                <label
                  htmlFor="edit-est-obs"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  Observação
                </label>
                <input
                  id="edit-est-obs"
                  type="text"
                  value={editEstObs}
                  onChange={(e) => setEditEstObs(e.target.value)}
                  style={estiloInput}
                />
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="submit"
                  className="btn-primario"
                  style={{
                    margin: 0,
                    padding: "8px 14px",
                    fontSize: "14px",
                    backgroundColor: tema.primariaBotao,
                  }}
                >
                  Salvar
                </button>
                <button
                  type="button"
                  style={estiloBotaoSecundario}
                  onClick={() => setItemEstoqueEditando(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {itemAdiando && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(2, 19, 48, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 50,
          }}
        >
          <div
            style={{
              backgroundColor: tema.fundoCard,
              borderRadius: "10px",
              border: `1px solid ${tema.borda}`,
              padding: "20px",
              width: "100%",
              maxWidth: "360px",
            }}
          >
            <h3
              style={{
                margin: "0 0 12px",
                fontSize: "16px",
                color: tema.primaria,
              }}
            >
              Adiar {itemAdiando.nomeMedicamento}
            </h3>
            <div className="campo-grupo" style={{ marginBottom: "14px" }}>
              <label
                htmlFor="hora-adiar"
                style={{ fontSize: "13px", color: tema.textoPrincipal }}
              >
                Novo horário
              </label>
              <input
                id="hora-adiar"
                type="time"
                value={horaPersonalizada}
                onChange={(e) => setHoraPersonalizada(e.target.value)}
                style={estiloInput}
              />
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="btn-primario"
                style={{
                  margin: 0,
                  padding: "8px 14px",
                  fontSize: "14px",
                  backgroundColor: tema.primariaBotao,
                }}
                onClick={() =>
                  void aplicarAdiar(
                    itemAdiando,
                    horaPersonalizada,
                    "horário personalizado",
                  )
                }
              >
                Confirmar
              </button>
              <button
                type="button"
                style={estiloBotaoSecundario}
                onClick={() => setItemAdiando(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {itemEditando && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(2, 19, 48, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 50,
          }}
        >
          <div
            style={{
              backgroundColor: tema.fundoCard,
              borderRadius: "10px",
              border: `1px solid ${tema.borda}`,
              padding: "20px",
              width: "100%",
              maxWidth: "400px",
            }}
          >
            <h3
              style={{
                margin: "0 0 12px",
                fontSize: "16px",
                color: tema.primaria,
              }}
            >
              Editar Medicamento
            </h3>

            {erroEdicao && (
              <div
                className="alerta-erro"
                style={{
                  marginBottom: "12px",
                  fontSize: "13px",
                  padding: "8px 10px",
                }}
              >
                {erroEdicao}
              </div>
            )}

            <form onSubmit={handleSalvarEdicao}>
              <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                <label
                  htmlFor="edit-nome"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  Nome do medicamento
                </label>
                <input
                  id="edit-nome"
                  type="text"
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  style={estiloInput}
                  required
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "8px",
                  marginBottom: "12px",
                }}
              >
                <button
                  type="button"
                  style={{
                    margin: 0,
                    padding: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    borderRadius: "8px",
                    border: `1px solid ${
                      editUsarComprimidos ? tema.primariaBotao : tema.borda
                    }`,
                    backgroundColor: editUsarComprimidos
                      ? tema.primariaBotao
                      : tema.btnSecundarioBg,
                    color: editUsarComprimidos
                      ? "#ffffff"
                      : tema.btnSecundarioTexto,
                    cursor: "pointer",
                  }}
                  onClick={() => setEditUsarComprimidos(true)}
                >
                  Comprimidos
                </button>
                <button
                  type="button"
                  style={{
                    margin: 0,
                    padding: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    borderRadius: "8px",
                    border: `1px solid ${
                      !editUsarComprimidos ? tema.primariaBotao : tema.borda
                    }`,
                    backgroundColor: !editUsarComprimidos
                      ? tema.primariaBotao
                      : tema.btnSecundarioBg,
                    color: !editUsarComprimidos
                      ? "#ffffff"
                      : tema.btnSecundarioTexto,
                    cursor: "pointer",
                  }}
                  onClick={() => setEditUsarComprimidos(false)}
                >
                  Dose (mg)
                </button>
              </div>

              <div className="campo-grupo" style={{ marginBottom: "12px" }}>
                <label
                  htmlFor="edit-medida"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  {editUsarComprimidos
                    ? "Quantidade de comprimidos (somente números)"
                    : "Dose em mg (somente números)"}
                </label>
                <input
                  id="edit-medida"
                  type="text"
                  inputMode="decimal"
                  value={editMedidaRaw}
                  onChange={(e) =>
                    handleMedidaChange(e.target.value, setEditMedidaRaw)
                  }
                  style={estiloInput}
                  required
                />
              </div>

              <div className="campo-grupo" style={{ marginBottom: "16px" }}>
                <label
                  htmlFor="edit-horario"
                  style={{ fontSize: "13px", color: tema.textoPrincipal }}
                >
                  Horário da dose
                </label>
                <input
                  id="edit-horario"
                  type="time"
                  value={editHorario}
                  onChange={(e) => setEditHorario(e.target.value)}
                  style={estiloInput}
                  required
                />
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="submit"
                  className="btn-primario"
                  style={{
                    margin: 0,
                    padding: "8px 14px",
                    fontSize: "14px",
                    backgroundColor: tema.primariaBotao,
                  }}
                  disabled={salvandoEdicao}
                >
                  {salvandoEdicao ? "Salvando..." : "Salvar Alterações"}
                </button>
                <button
                  type="button"
                  style={estiloBotaoSecundario}
                  onClick={() => setItemEditando(null)}
                  disabled={salvandoEdicao}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {itemExcluindo && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(2, 19, 48, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 50,
          }}
        >
          <div
            style={{
              backgroundColor: tema.fundoCard,
              borderRadius: "10px",
              border: `1px solid ${tema.borda}`,
              padding: "20px",
              width: "100%",
              maxWidth: "380px",
            }}
          >
            <h3
              style={{
                margin: "0 0 8px",
                fontSize: "16px",
                color: modoNoturno ? "#fca5a5" : "#b91c1c",
              }}
            >
              Remover Medicamento
            </h3>
            <p
              style={{
                margin: "0 0 16px",
                fontSize: "14px",
                color: tema.textoSecundario,
              }}
            >
              Deseja desativar <strong>{itemExcluindo.nomeMedicamento}</strong>{" "}
              ({itemExcluindo.horario}) dos agendamentos ativos?
            </p>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => void handleConfirmarExclusao()}
                disabled={excluindo}
                style={{
                  margin: 0,
                  padding: "8px 14px",
                  fontSize: "14px",
                  fontWeight: 600,
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#b91c1c",
                  color: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {excluindo ? "Removendo..." : "Sim, remover"}
              </button>
              <button
                type="button"
                style={estiloBotaoSecundario}
                onClick={() => setItemExcluindo(null)}
                disabled={excluindo}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}