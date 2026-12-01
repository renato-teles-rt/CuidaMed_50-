export interface MedicationItem {
  id: string;
  name: string;
  dosage: string;
  notes: string;
  createdAt: string;
}

export interface ConsumptionHistoryEntry {
  id: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  takenAt: string;
}

export type SupportTicketStatus = "Aberto" | "Em Análise" | "Resolvido";

export interface SupportTicket {
  id: string;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  createdAt: string;
}

export interface HistoryPeriodFilter {
  from: string;
  to: string;
}

export interface CareModuleState {
  medications: MedicationItem[];
  history: ConsumptionHistoryEntry[];
  supportTicket: SupportTicket | null;
}
