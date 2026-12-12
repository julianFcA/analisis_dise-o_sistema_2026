import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/current-user";
import {
  cancelSurgeryRequestForOwner,
  findSurgeryRequestByOwner,
  findSurgeryRequestByProvider,
  updateSurgeryRequestForProvider,
} from "@/lib/repositories/surgeries";
import { canTransitionSurgeryRequest } from "@/lib/surgeries";

import { parseObjectId, readJsonBody } from "../../validation";
import { toSurgeryRequestResponse } from "../../serialization";
import { requireSurgeryOwner, requireSurgeryProvider } from "../../session";
import {
  parseOwnerSurgeryAction,
  parseProviderSurgeryUpdate,
} from "../../validation";

type SurgeryRequestRouteContext = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json(
    { error: "La solicitud no existe." },
    { status: 404 }
  );
}

function invalidId() {
  return NextResponse.json(
    { error: "El identificador de solicitud no es válido." },
    { status: 400 }
  );
}

async function getRequestId(
  context: SurgeryRequestRouteContext
): Promise<ObjectId | null> {
  const { id } = await context.params;
  return parseObjectId(id);
}

export async function GET(
  _request: Request,
  context: SurgeryRequestRouteContext
) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const id = await getRequestId(context);
  if (!id) return invalidId();

  try {
    const request =
      auth.user.role === "owner"
        ? await findSurgeryRequestByOwner(
            new ObjectId(auth.user.id),
            id
          )
        : auth.user.role === "provider" &&
            auth.user.providerId &&
            ObjectId.isValid(auth.user.providerId)
          ? await findSurgeryRequestByProvider(
              new ObjectId(auth.user.providerId),
              id
            )
          : null;

    return request
      ? NextResponse.json(toSurgeryRequestResponse(request))
      : notFound();
  } catch (error) {
    console.error("GET /api/surgeries/requests/[id]", error);
    return NextResponse.json(
      { error: "Error inesperado al consultar la solicitud." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: SurgeryRequestRouteContext
) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const id = await getRequestId(context);
  if (!id) return invalidId();

  const body = await readJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  try {
    if (auth.user.role === "owner") {
      const owner = await requireSurgeryOwner();
      if ("response" in owner) return owner.response;
      const parsed = parseOwnerSurgeryAction(body.data);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 403 });
      }

      const result = await cancelSurgeryRequestForOwner(owner.userId, id);
      if (!result.ok) {
        const status = result.reason === "not_found" ? 404 : 409;
        const error =
          result.reason === "not_found"
            ? "La solicitud no existe."
            : "La solicitud ya no se puede cancelar.";
        return NextResponse.json({ error }, { status });
      }
      return NextResponse.json(toSurgeryRequestResponse(result.request));
    }

    if (auth.user.role !== "provider" || !auth.user.providerId) {
      return NextResponse.json(
        { error: "Solo el proveedor asignado puede modificar el estado." },
        { status: 403 }
      );
    }

    const provider = await requireSurgeryProvider();
    if ("response" in provider) return provider.response;
    const parsed = parseProviderSurgeryUpdate(body.data);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const current = await findSurgeryRequestByProvider(provider.providerId, id);
    if (!current) return notFound();

    if (!canTransitionSurgeryRequest(current.status, parsed.data.status)) {
      return NextResponse.json(
        {
          error: `Transición no permitida: ${current.status} → ${parsed.data.status}.`,
        },
        { status: 409 }
      );
    }

    if (
      parsed.data.status === "rescheduled" &&
      parsed.data.slotId?.toHexString() === current.slotId.toHexString()
    ) {
      return NextResponse.json(
        { error: "Selecciona un horario diferente para reprogramar." },
        { status: 400 }
      );
    }

    const result = await updateSurgeryRequestForProvider({
      providerId: provider.providerId,
      id,
      ...parsed.data,
    });
    if (!result.ok) {
      const status = result.reason === "not_found" ? 404 : 409;
      const error =
        result.reason === "not_found"
          ? "La solicitud no existe."
          : result.reason === "slot_unavailable"
            ? "El nuevo horario ya no está disponible."
            : result.reason === "stale"
              ? "La solicitud cambió; recarga antes de intentar nuevamente."
              : "La transición solicitada no está permitida.";
      return NextResponse.json({ error }, { status });
    }

    return NextResponse.json(toSurgeryRequestResponse(result.request));
  } catch (error) {
    console.error("PATCH /api/surgeries/requests/[id]", error);
    return NextResponse.json(
      { error: "Error inesperado al actualizar la solicitud." },
      { status: 500 }
    );
  }
}
