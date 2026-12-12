import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/current-user";
import { createSurgeryOfferingForProvider, findActiveSurgeryOfferings } from "@/lib/repositories/surgeries";

import { requireSurgeryProvider } from "./session";
import { toSurgeryOfferingResponse } from "./serialization";
import {
  parseNewSurgeryOffering,
  readJsonBody,
} from "./validation";

/** GET /api/surgeries: ofertas activas y sus horarios reales aún disponibles. */
export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  try {
    const offerings = await findActiveSurgeryOfferings();
    const ownedOfferingIds =
      auth.user.role === "provider" &&
      auth.user.providerId &&
      ObjectId.isValid(auth.user.providerId)
        ? offerings
            .filter(
              ({ offering }) =>
                offering.providerId.toHexString() === auth.user.providerId
            )
            .map(({ offering }) => offering._id.toHexString())
        : [];
    return NextResponse.json({
      offerings: offerings.map(toSurgeryOfferingResponse),
      canManage: auth.user.role === "provider" && Boolean(auth.user.providerId),
      ownedOfferingIds,
    });
  } catch (error) {
    console.error("GET /api/surgeries", error);
    return NextResponse.json(
      { error: "Error inesperado al consultar las cirugías disponibles." },
      { status: 500 }
    );
  }
}

/** POST /api/surgeries: un proveedor publica un procedimiento que ofrece. */
export async function POST(request: Request) {
  const auth = await requireSurgeryProvider();
  if ("response" in auth) return auth.response;

  const body = await readJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const parsed = parseNewSurgeryOffering(body.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const offering = await createSurgeryOfferingForProvider(
      auth.providerId,
      parsed.data
    );
    if (!offering) {
      return NextResponse.json(
        { error: "El proveedor asociado no está activo." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        id: offering._id.toHexString(),
        procedureName: offering.procedureName,
        description: offering.description,
        ...(offering.estimatedPrice !== undefined
          ? { estimatedPrice: offering.estimatedPrice }
          : {}),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/surgeries", error);
    return NextResponse.json(
      { error: "Error inesperado al publicar el procedimiento." },
      { status: 500 }
    );
  }
}
