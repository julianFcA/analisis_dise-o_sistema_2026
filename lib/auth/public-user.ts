import type { UserDocument, UserRole } from "@/lib/models";

/**
 * Usuario expuesto al frontend.
 *
 * Es una proyección deliberadamente explícita: `passwordHash`, `_id` como
 * `ObjectId`, `createdAt` y `updatedAt` no forman parte del tipo y no pueden
 * filtrarse al construir el objeto campo a campo.
 */
export type PublicUser = {
  /** `users._id` serializado como string. */
  id: string;
  name: string;
  email: string;
  role: UserRole;
  providerId?: string;
  phone?: string;
  avatarUrl?: string;
};

/** Convertir un documento de MongoDB en la representación segura para el cliente. */
export function toPublicUser(user: UserDocument): PublicUser {
  const publicUser: PublicUser = {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };

  if (user.phone !== undefined) publicUser.phone = user.phone;
  if (user.avatarUrl !== undefined) publicUser.avatarUrl = user.avatarUrl;
  if (user.providerId !== undefined) {
    publicUser.providerId = user.providerId.toHexString();
  }

  return publicUser;
}
