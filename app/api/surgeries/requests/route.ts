import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/current-user";
import {
  createSurgeryRequestForOwner,
  findSurgeryRequestsByOwner,
  findSurgeryRequestsByProvider,
} from "@/lib/repositories/surgeries";

import { requireSurgeryOwner } from "../session";
import { toSurgeryRequestResponse } from "../serialization";
import {
  parseNewSurgeryRequest,
  readJsonBody,
} from "../validation";

/** GET /api/surgeries/requests: solicitudes propias o de la clínica vinculada. */
export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  try {
    if (auth.user.role === "owner") {
      const owner = await requireSurgeryOwner();
      if ("response" in owner) return owner.response;
      const requests = await findSurgeryRequestsByOwner(owner.userId);
      return NextResponse.json({
        requests: requests.map(toSurgeryRequestResponse),
        canManage: false,
      });
    }

    if (
      auth.user.role !== "provider" ||
      !auth.user.providerId ||
      !ObjectId.isValid(auth.user.providerId)
    ) {
      return NextResponse.json(
        { error: "La cuenta no tiene un proveedor válido asociado." },
        { status: 403 }
      );
    }

    const requests = await findSurgeryRequestsByProvider(
      new ObjectId(auth.user.providerId)
    );
    return NextResponse.json({
      requests: requests.map(toSurgeryRequestResponse),
      canManage: true,
    });
  } catch (error) {
    console.error("GET /api/surgeries/requests", error);
    return NextResponse.json(
      { error: "Error inesperado al obtener las solicitudes." },
      { status: 500 }
    );
  }
}

/** POST /api/surgeries/requests: reserva atómicamente un horario y queda pendiente. */
export async function POST(request: Request) {
  const auth = await requireSurgeryOwner();
  if ("response" in auth) return auth.response;

  const body = await readJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const parsed = parseNewSurgeryRequest(body.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await createSurgeryRequestForOwner({
      userId: auth.userId,
      ...parsed.data,
    });

    if (!result.ok) {
      const status = result.reason === "pet_not_found" ? 404 : 409;
      const error =
        result.reason === "pet_not_found"
          ? "La mascota no existe o no pertenece a esta cuenta."
          : result.reason === "offering_unavailable"
            ? "El procedimiento o proveedor ya no está disponible."
            : "Ese horario ya no está disponible. Actualiza el catálogo.";
      return NextResponse.json({ error }, { status });
    }

    return NextResponse.json(
      toSurgeryRequestResponse(result.request),
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/surgeries/requests", error);
    return NextResponse.json(
      { error: "Error inesperado al crear la solicitud." },
      { status: 500 }
    );
  }
}
