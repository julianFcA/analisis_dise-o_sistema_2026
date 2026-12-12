import {
  SURGERY_REQUEST_STATUSES,
  type SurgeryRequestStatus,
} from "@/lib/models";
import {
  MAX_SURGERY_NOTES,
} from "@/lib/surgeries";
import type { ObjectId } from "mongodb";

import {
  parseObjectId,
  readJsonBody,
  type ValidationResult,
} from "../service-requests/validation";

export { parseObjectId, readJsonBody };

export type NewSurgeryOffering = {
  procedureName: string;
  description: string;
  estimatedPrice?: number;
};

export type NewSurgerySlot = {
  offeringId: ObjectId;
  startsAt: Date;
};

export type NewSurgeryRequest = {
  petId: ObjectId;
  offeringId: ObjectId;
  slotId: ObjectId;
  notes?: string;
};

export type ProviderSurgeryUpdate = {
  status: SurgeryRequestStatus;
  slotId?: ObjectId;
};

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;
function fail<T>(error: string): ValidationResult<T> {
  return { ok: false, error };
}

function readId(value: unknown, field: string): ValidationResult<ObjectId> {
  if (typeof value !== "string" || !OBJECT_ID_PATTERN.test(value)) {
    return fail(`El campo "${field}" debe ser un ObjectId válido.`);
  }

  const parsed = parseObjectId(value);
  return parsed ? { ok: true, data: parsed } : fail(`El campo "${field}" no es válido.`);
}

function checkExactFields(
  body: Record<string, unknown>,
  allowed: readonly string[]
): string | null {
  return (
    Object.keys(body).find((field) => !allowed.includes(field)) ?? null
  );
}

export function parseNewSurgeryOffering(
  body: Record<string, unknown>
): ValidationResult<NewSurgeryOffering> {
  const unknown = checkExactFields(body, [
    "procedureName",
    "description",
    "estimatedPrice",
  ]);
  if (unknown) return fail(`El campo "${unknown}" no está permitido.`);

  if (
    typeof body.procedureName !== "string" ||
    body.procedureName.trim().length < 3 ||
    body.procedureName.trim().length > 100
  ) {
    return fail('El campo "procedureName" debe tener entre 3 y 100 caracteres.');
  }

  if (
    typeof body.description !== "string" ||
    body.description.trim().length < 10 ||
    body.description.trim().length > 500
  ) {
    return fail('El campo "description" debe tener entre 10 y 500 caracteres.');
  }

  const data: NewSurgeryOffering = {
    procedureName: body.procedureName.trim(),
    description: body.description.trim(),
  };

  if (body.estimatedPrice !== undefined) {
    if (
      typeof body.estimatedPrice !== "number" ||
      !Number.isFinite(body.estimatedPrice) ||
      body.estimatedPrice < 0 ||
      body.estimatedPrice > 1_000_000_000
    ) {
      return fail('El campo "estimatedPrice" debe ser un precio válido mayor o igual a cero.');
    }

    data.estimatedPrice = body.estimatedPrice;
  }

  return { ok: true, data };
}

export function parseNewSurgerySlot(
  body: Record<string, unknown>,
  now: Date = new Date()
): ValidationResult<NewSurgerySlot> {
  const unknown = checkExactFields(body, ["offeringId", "startsAt"]);
  if (unknown) return fail(`El campo "${unknown}" no está permitido.`);

  const offeringId = readId(body.offeringId, "offeringId");
  if (!offeringId.ok) return offeringId;

  if (
    typeof body.startsAt !== "string" ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(body.startsAt)
  ) {
    return fail('El campo "startsAt" debe ser una fecha ISO 8601 con zona horaria.');
  }

  const startsAt = new Date(body.startsAt);
  if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= now.getTime()) {
    return fail('El campo "startsAt" debe ser una fecha futura válida.');
  }

  return { ok: true, data: { offeringId: offeringId.data, startsAt } };
}

export function parseNewSurgeryRequest(
  body: Record<string, unknown>
): ValidationResult<NewSurgeryRequest> {
  const unknown = checkExactFields(body, [
    "petId",
    "offeringId",
    "slotId",
    "notes",
  ]);
  if (unknown) return fail(`El campo "${unknown}" no está permitido.`);

  const petId = readId(body.petId, "petId");
  if (!petId.ok) return petId;
  const offeringId = readId(body.offeringId, "offeringId");
  if (!offeringId.ok) return offeringId;
  const slotId = readId(body.slotId, "slotId");
  if (!slotId.ok) return slotId;

  const data: NewSurgeryRequest = {
    petId: petId.data,
    offeringId: offeringId.data,
    slotId: slotId.data,
  };

  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") {
      return fail('El campo "notes" debe ser un texto.');
    }

    const notes = body.notes.trim();
    if (notes.length > MAX_SURGERY_NOTES) {
      return fail(
        `El campo "notes" no puede superar ${MAX_SURGERY_NOTES} caracteres.`
      );
    }
    if (notes) data.notes = notes;
  }

  return { ok: true, data };
}

export function parseOwnerSurgeryAction(
  body: Record<string, unknown>
): ValidationResult<{ action: "cancel" }> {
  const unknown = checkExactFields(body, ["action"]);
  if (unknown) return fail(`El campo "${unknown}" no está permitido.`);

  if (body.action !== "cancel") {
    return fail('El propietario solo puede enviar { "action": "cancel" }.');
  }

  return { ok: true, data: { action: "cancel" } };
}

export function parseProviderSurgeryUpdate(
  body: Record<string, unknown>
): ValidationResult<ProviderSurgeryUpdate> {
  const unknown = checkExactFields(body, ["status", "slotId"]);
  if (unknown) return fail(`El campo "${unknown}" no está permitido.`);

  if (
    typeof body.status !== "string" ||
    !(SURGERY_REQUEST_STATUSES as readonly string[]).includes(body.status)
  ) {
    return fail(
      `El campo "status" debe ser uno de: ${SURGERY_REQUEST_STATUSES.join(", ")}.`
    );
  }

  const data: ProviderSurgeryUpdate = {
    status: body.status as SurgeryRequestStatus,
  };

  if (body.slotId !== undefined) {
    const slotId = readId(body.slotId, "slotId");
    if (!slotId.ok) return slotId;
    data.slotId = slotId.data;
  }

  if (data.status === "rescheduled" && !data.slotId) {
    return fail('El campo "slotId" es obligatorio al reprogramar.');
  }

  if (data.status !== "rescheduled" && data.slotId) {
    return fail('El campo "slotId" solo se permite al reprogramar.');
  }

  return { ok: true, data };
}

