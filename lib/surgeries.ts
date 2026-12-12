import type {
  SurgeryRequestStatus,
} from "@/lib/models";

export type SurgeryOffering = {
  id: string;
  procedureName: string;
  description: string;
  estimatedPrice?: number;
  provider: {
    id: string;
    name: string;
    city?: string;
    address?: string;
    imageUrl?: string;
  };
  availableSlots: { id: string; startsAt: string }[];
};

export type SurgeryRequest = {
  id: string;
  petId: string;
  petName: string;
  offeringId: string;
  procedureName: string;
  providerId: string;
  providerName: string;
  slotId: string;
  scheduledAt: string;
  status: SurgeryRequestStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export const SURGERY_STATUS_LABELS: Record<SurgeryRequestStatus, string> = {
  pending_review: "Pendiente de revisión",
  veterinary_assessment_pending: "Pendiente de valoración veterinaria",
  confirmed: "Confirmada",
  rescheduled: "Reprogramada",
  completed: "Completada",
  cancelled: "Cancelada",
};

export const SURGERY_STATUS_BADGE: Record<
  SurgeryRequestStatus,
  "pending" | "review" | "success" | "disabled" | "canceled"
> = {
  pending_review: "pending",
  veterinary_assessment_pending: "review",
  confirmed: "success",
  rescheduled: "review",
  completed: "success",
  cancelled: "canceled",
};

export const MAX_SURGERY_NOTES = 500;

export type SurgeryRequestFormValues = {
  petId: string;
  offeringId: string;
  slotId: string;
  notes: string;
};

export type SurgeryRequestFormErrors = Partial<
  Record<keyof SurgeryRequestFormValues, string>
>;

/** Valida los campos que el propietario necesita para solicitar un slot. */
export function validateSurgeryRequestForm(
  values: SurgeryRequestFormValues
): SurgeryRequestFormErrors {
  const errors: SurgeryRequestFormErrors = {};

  if (!values.petId) errors.petId = "Selecciona una mascota.";
  if (!values.offeringId) errors.offeringId = "Selecciona un procedimiento.";
  if (!values.slotId) errors.slotId = "Selecciona un horario disponible.";
  if (values.notes.length > MAX_SURGERY_NOTES) {
    errors.notes = `Usa ${MAX_SURGERY_NOTES} caracteres o menos.`;
  }

  return errors;
}

const STATUS_TRANSITIONS: Record<
  SurgeryRequestStatus,
  readonly SurgeryRequestStatus[]
> = {
  pending_review: [
    "veterinary_assessment_pending",
    "confirmed",
    "cancelled",
  ],
  veterinary_assessment_pending: ["confirmed", "rescheduled", "cancelled"],
  confirmed: ["rescheduled", "completed", "cancelled"],
  rescheduled: [
    "veterinary_assessment_pending",
    "confirmed",
    "completed",
    "cancelled",
  ],
  completed: [],
  cancelled: [],
};

export function canTransitionSurgeryRequest(
  from: SurgeryRequestStatus,
  to: SurgeryRequestStatus
): boolean {
  return from === to || STATUS_TRANSITIONS[from].includes(to);
}

export function getSurgeryRequestTransitions(
  status: SurgeryRequestStatus
): readonly SurgeryRequestStatus[] {
  return STATUS_TRANSITIONS[status];
}
