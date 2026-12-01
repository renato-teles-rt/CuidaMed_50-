import type {
  CareModuleState,
  ConsumptionHistoryEntry,
  MedicationItem,
  SupportTicket,
} from "../types/cuidamedModulo";

export const CARE_MODULE_STORAGE_KEY = "cuidamed50.modulo-cuidado.v1";

const VALID_TICKET_STATUSES = ["Aberto", "Em Análise", "Resolvido"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isMedication(value: unknown): value is MedicationItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.dosage === undefined || typeof value.dosage === "string") &&
    typeof value.notes === "string" &&
    typeof value.createdAt === "string"
  );
}

function isHistoryEntry(value: unknown): value is ConsumptionHistoryEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.medicationId === "string" &&
    typeof value.medicationName === "string" &&
    (value.dosage === undefined || typeof value.dosage === "string") &&
    typeof value.takenAt === "string"
  );
}

function isSupportTicket(value: unknown): value is SupportTicket | null {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.subject === "string" &&
    typeof value.description === "string" &&
    typeof value.status === "string" &&
    (VALID_TICKET_STATUSES as readonly string[]).includes(value.status) &&
    typeof value.createdAt === "string"
  );
}

export function isCareModuleState(value: unknown): value is CareModuleState {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.medications) &&
    value.medications.every(isMedication) &&
    Array.isArray(value.history) &&
    value.history.every(isHistoryEntry) &&
    (value.supportTicket === undefined || isSupportTicket(value.supportTicket))
  );
}

export function loadCareModuleState(): CareModuleState {
  const savedState = window.localStorage.getItem(CARE_MODULE_STORAGE_KEY);
  if (savedState === null) {
    return { medications: [], history: [], supportTicket: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(savedState);
  } catch (error) {
    throw new Error(
      "Os dados salvos estão inválidos. Limpe os dados do site para começar novamente.",
      { cause: error },
    );
  }

  if (!isCareModuleState(parsed)) {
    throw new Error("O formato dos dados salvos não é reconhecido.");
  }

  const medications: MedicationItem[] = parsed.medications.map(
    (medication) => ({
      ...medication,
      dosage: medication.dosage?.trim() || "Não informada",
    }),
  );

  const dosagesByMedicationId = new Map(
    medications.map((medication) => [medication.id, medication.dosage]),
  );

  const history: ConsumptionHistoryEntry[] = parsed.history.map((entry) => ({
    ...entry,
    dosage:
      entry.dosage?.trim() ||
      dosagesByMedicationId.get(entry.medicationId) ||
      "Não informada",
  }));

  return {
    medications,
    history,
    supportTicket: parsed.supportTicket ?? null,
  };
}

export function saveCareModuleState(state: CareModuleState): void {
  if (!isCareModuleState(state)) {
    throw new Error(
      "Não foi possível salvar: os dados do aplicativo são inválidos.",
    );
  }
  window.localStorage.setItem(CARE_MODULE_STORAGE_KEY, JSON.stringify(state));
}
