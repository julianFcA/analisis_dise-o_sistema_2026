import { NextResponse } from "next/server";

import { createSurgerySlotForProvider } from "@/lib/repositories/surgeries";

import { requireSurgeryProvider } from "../session";
import { toSurgerySlotResponse } from "../serialization";
import { parseNewSurgerySlot, readJsonBody } from "../validation";

/** POST /api/surgeries/slots: publica un horario futuro para una oferta propia. */
export async function POST(request: Request) {
  const auth = await requireSurgeryProvider();
  if ("response" in auth) return auth.response;

  const body = await readJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const parsed = parseNewSurgerySlot(body.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await createSurgerySlotForProvider(
      auth.providerId,
      parsed.data.offeringId,
      parsed.data.startsAt
    );

    if (!result.ok) {
      const status = result.reason === "offering_unavailable" ? 404 : 409;
      const message =
        result.reason === "offering_unavailable"
          ? "El procedimiento no existe o no pertenece a este proveedor."
          : result.reason === "duplicate"
            ? "Ya existe un horario de este proveedor en esa fecha y hora."
            : "El horario debe ser futuro.";

      return NextResponse.json({ error: message }, { status });
    }

    return NextResponse.json(toSurgerySlotResponse(result.slot), {
      status: 201,
    });
  } catch (error) {
    console.error("POST /api/surgeries/slots", error);
    return NextResponse.json(
      { error: "Error inesperado al publicar el horario." },
      { status: 500 }
    );
  }
}
