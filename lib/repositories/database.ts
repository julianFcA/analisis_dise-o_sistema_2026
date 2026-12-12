import type { Db } from "mongodb";

import getMongoClient from "@/lib/mongodb";

/**
 * Base de datos usada por la aplicación (`app/api/pets/route.ts` ya la utiliza).
 * `docs/database.md` define las colecciones, no el nombre de la base.
 */
export const DATABASE_NAME = "petcare";

/**
 * Reutiliza la única conexión de `lib/mongodb.ts`; no abre conexiones nuevas.
 * El driver administra el pool, por lo que cada operación puede pedir el
 * handle sin coste adicional.
 */
export async function getDatabase(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(DATABASE_NAME);
}
