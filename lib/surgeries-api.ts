import type { SurgeryRequestStatus } from "@/lib/models";
import type { SurgeryOffering, SurgeryRequest } from "@/lib/surgeries";

const JSON_HEADERS = { "Content-Type": "application/json" } as const;
const SURGERY_STATUSES: readonly string[] = [
  "pending_review",
  "veterinary_assessment_pending",
  "confirmed",
  "rescheduled",
  "completed",
  "cancelled",
];

export class SurgeriesApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SurgeriesApiError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isSurgeryStatus(value: unknown): value is SurgeryRequestStatus {
  return (
    typeof value === "string" && SURGERY_STATUSES.includes(value)
  );
}

async function parseError(response: Response): Promise<SurgeriesApiError> {
  let message = "No pudimos completar la operación. Inténtalo de nuevo.";

  try {
    const data: unknown = await response.json();
    if (isRecord(data) && typeof data.error === "string") {
      message = data.error;
    }
  } catch {
    // La respuesta de error no era JSON; se conserva el mensaje por defecto.
  }

  if (response.status === 401) {
    message = "Tu sesión expiró. Inicia sesión de nuevo para continuar.";
  }

  return new SurgeriesApiError(message, response.status);
}

async function requestJson(
  path: string,
  init?: RequestInit
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    console.error(`Network error for ${path}`, error);
    throw new SurgeriesApiError(
      "No pudimos conectar con PetCare. Revisa tu conexión e inténtalo de nuevo.",
      0
    );
  }

  if (!response.ok) throw await parseError(response);

  try {
    return await response.json();
  } catch {
    throw new SurgeriesApiError("Respuesta inesperada del servidor.", 500);
  }
}

function toOffering(value: unknown): SurgeryOffering | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  if (
    typeof value.procedureName !== "string" ||
    typeof value.description !== "string" ||
    !isRecord(value.provider) ||
    typeof value.provider.id !== "string" ||
    typeof value.provider.name !== "string" ||
    !Array.isArray(value.availableSlots)
  ) {
    return null;
  }

  const slots = value.availableSlots.flatMap((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.startsAt !== "string" ||
      Number.isNaN(Date.parse(item.startsAt))
    ) {
      return [];
    }
    return [{ id: item.id, startsAt: item.startsAt }];
  });

  const estimatedPrice =
    typeof value.estimatedPrice === "number" &&
    Number.isFinite(value.estimatedPrice)
      ? value.estimatedPrice
      : undefined;

  return {
    id: value.id,
    procedureName: value.procedureName,
    description: value.description,
    ...(estimatedPrice !== undefined ? { estimatedPrice } : {}),
    provider: {
      id: value.provider.id,
      name: value.provider.name,
      city: optionalString(value.provider.city),
      address: optionalString(value.provider.address),
      imageUrl: optionalString(value.provider.imageUrl),
    },
    availableSlots: slots,
  };
}

function toSurgeryRequest(value: unknown): SurgeryRequest | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.petId !== "string" ||
    typeof value.petName !== "string" ||
    typeof value.offeringId !== "string" ||
    typeof value.procedureName !== "string" ||
    typeof value.providerId !== "string" ||
    typeof value.providerName !== "string" ||
    typeof value.slotId !== "string" ||
    typeof value.scheduledAt !== "string" ||
    Number.isNaN(Date.parse(value.scheduledAt)) ||
    !isSurgeryStatus(value.status) ||
    typeof value.createdAt !== "string" ||
    typeof value.updatedAt !== "string"
  ) {
    return null;
  }

  return {
    id: value.id,
    petId: value.petId,
    petName: value.petName,
    offeringId: value.offeringId,
    procedureName: value.procedureName,
    providerId: value.providerId,
    providerName: value.providerName,
    slotId: value.slotId,
    scheduledAt: value.scheduledAt,
    status: value.status,
    notes: optionalString(value.notes),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export type SurgeryCatalogResponse = {
  offerings: SurgeryOffering[];
  ownedOfferingIds: string[];
  canManage: boolean;
};

export async function fetchSurgeryCatalog(): Promise<SurgeryCatalogResponse> {
  const data = await requestJson("/api/surgeries", {
    method: "GET",
    cache: "no-store",
  });
  if (!isRecord(data) || !Array.isArray(data.offerings)) {
    throw new SurgeriesApiError("Respuesta inesperada del catálogo.", 500);
  }

  return {
    offerings: data.offerings
      .map(toOffering)
      .filter((item): item is SurgeryOffering => item !== null),
    ownedOfferingIds:
      Array.isArray(data.ownedOfferingIds) &&
      data.ownedOfferingIds.every((id) => typeof id === "string")
        ? data.ownedOfferingIds
        : [],
    canManage: data.canManage === true,
  };
}

export type SurgeryRequestsResponse = {
  requests: SurgeryRequest[];
  canManage: boolean;
};

export async function fetchSurgeryRequests(): Promise<SurgeryRequestsResponse> {
  const data = await requestJson("/api/surgeries/requests", {
    method: "GET",
    cache: "no-store",
  });
  if (!isRecord(data) || !Array.isArray(data.requests)) {
    throw new SurgeriesApiError("Respuesta inesperada de solicitudes.", 500);
  }

  return {
    requests: data.requests
      .map(toSurgeryRequest)
      .filter((item): item is SurgeryRequest => item !== null),
    canManage: data.canManage === true,
  };
}

export async function createSurgeryRequest(input: {
  petId: string;
  offeringId: string;
  slotId: string;
  notes?: string;
}): Promise<SurgeryRequest> {
  const data = await requestJson("/api/surgeries/requests", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  const request = toSurgeryRequest(data);
  if (!request) {
    throw new SurgeriesApiError("Respuesta inesperada al crear la solicitud.", 500);
  }
  return request;
}

export async function cancelSurgeryRequest(id: string): Promise<SurgeryRequest> {
  const data = await requestJson(
    `/api/surgeries/requests/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ action: "cancel" }),
    }
  );
  const request = toSurgeryRequest(data);
  if (!request) {
    throw new SurgeriesApiError("Respuesta inesperada al cancelar.", 500);
  }
  return request;
}

export async function updateSurgeryRequest(
  id: string,
  input: { status: SurgeryRequestStatus; slotId?: string }
): Promise<SurgeryRequest> {
  const data = await requestJson(
    `/api/surgeries/requests/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify(input),
    }
  );
  const request = toSurgeryRequest(data);
  if (!request) {
    throw new SurgeriesApiError("Respuesta inesperada al actualizar.", 500);
  }
  return request;
}

export async function createSurgeryOffering(input: {
  procedureName: string;
  description: string;
  estimatedPrice?: number;
}): Promise<void> {
  await requestJson("/api/surgeries", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
}

export async function createSurgerySlot(input: {
  offeringId: string;
  startsAt: string;
}): Promise<void> {
  await requestJson("/api/surgeries/slots", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
}
