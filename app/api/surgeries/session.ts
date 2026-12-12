import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/current-user";
import type { PublicUser } from "@/lib/auth/public-user";

type SurgerySessionError = { response: NextResponse };
type AuthenticatedUser =
  | { user: PublicUser }
  | SurgerySessionError;
export type SurgeryOwnerSession =
  | { user: PublicUser; userId: ObjectId }
  | SurgerySessionError;
export type SurgeryProviderSession =
  | { user: PublicUser; providerId: ObjectId }
  | SurgerySessionError;

function invalidSessionResponse() {
  console.error("Sesión de cirugías con un ObjectId inválido.");
  return NextResponse.json(
    { error: "Error inesperado al procesar la solicitud." },
    { status: 500 }
  );
}

function roleRequiredResponse(role: "owner" | "provider") {
  return NextResponse.json(
    {
      error:
        role === "owner"
          ? "Solo los propietarios pueden solicitar o cancelar cirugías."
          : "Solo el proveedor asignado puede gestionar esta operación.",
    },
    { status: 403 }
  );
}

async function authenticatedUser(): Promise<AuthenticatedUser> {
  const result = await requireUser();
  if (result.response) return { response: result.response };
  return { user: result.user };
}

export async function requireSurgeryOwner(): Promise<SurgeryOwnerSession> {
  const auth = await authenticatedUser();
  if ("response" in auth) return { response: auth.response };
  if (auth.user.role !== "owner") {
    return { response: roleRequiredResponse("owner") };
  }

  if (!ObjectId.isValid(auth.user.id)) {
    return { response: invalidSessionResponse() };
  }

  return { user: auth.user, userId: new ObjectId(auth.user.id) };
}

export async function requireSurgeryProvider(): Promise<SurgeryProviderSession> {
  const auth = await authenticatedUser();
  if ("response" in auth) return { response: auth.response };
  if (auth.user.role !== "provider" || !auth.user.providerId) {
    return { response: roleRequiredResponse("provider") };
  }

  if (!ObjectId.isValid(auth.user.providerId)) {
    return { response: invalidSessionResponse() };
  }

  return {
    user: auth.user,
    providerId: new ObjectId(auth.user.providerId),
  };
}
