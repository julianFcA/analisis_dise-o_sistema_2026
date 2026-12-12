import type { ObjectId } from "mongodb";

/** Roles permitidos para `users.role` (ver `docs/database.md` §4.5). */
export const USER_ROLES = ["owner", "provider"] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Colección MongoDB de usuarios. */
export const USERS_COLLECTION = "users";

/**
 * Documento de la colección `users`.
 *
 * `_id` se declara explícitamente porque el modelo es la representación del
 * documento almacenado; los insumos de creación se validarán en la capa de API.
 */
export type UserDocument = {
  _id: ObjectId;
  name: string;
  email: string;
  /** Contraseña almacenada de forma segura (nunca en texto plano). */
  passwordHash: string;
  phone?: string;
  avatarUrl?: string;
  role: UserRole;
  /** Cuenta proveedor vinculada administrativamente a `providers._id`. */
  providerId?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
