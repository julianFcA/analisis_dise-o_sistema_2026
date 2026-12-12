/**
 * Inicializa los índices documentados de MongoDB (`docs/database.md` §12).
 *
 * Infraestructura, no seed: `scripts/seed.ts` solo carga datos. Se ejecuta con
 * `npm run db:indexes` (`scripts/indexes.mjs` arranca este archivo con el alias
 * `@/`) y reutiliza `getDatabase()`, la única conexión de `lib/mongodb.ts`.
 *
 * Aborta sin modificar nada si hay duplicados por `providerId + serviceId`.
 * Para el resto de colecciones, un índice único con duplicados se omite (no se
 * toca ningún documento) y el conflicto se informa al final.
 */
import { closeMongoConnection } from "@/lib/mongodb";
import {
  ensureDocumentedIndexes,
  ensureProviderServiceIndexes,
  type DocumentedIndexesReport,
  type DocumentedIndexSummary,
} from "@/lib/repositories/indexes";

/** `users.email_1 (email: 1) [unique]`. */
function describeIndex(index: DocumentedIndexSummary): string {
  const flags = [
    index.unique ? "unique" : null,
    index.ttl ? "TTL" : null,
  ].filter((flag): flag is string => flag !== null);

  const suffix = flags.length > 0 ? ` [${flags.join(", ")}]` : "";

  return `${index.collection}.${index.name} (${index.keys})${suffix}`;
}

function printReport(report: DocumentedIndexesReport): void {
  console.log("Índices documentados (users, pets, serviceRequests, sessions):");

  if (report.created.length > 0) {
    console.log("  creados:");
    for (const index of report.created) {
      console.log(`    - ${describeIndex(index)}`);
    }
  }

  if (report.existing.length > 0) {
    console.log("  ya existentes:");
    for (const index of report.existing) {
      console.log(`    - ${describeIndex(index)}`);
    }
  }

  if (report.skipped.length > 0) {
    console.log("  omitidos:");
    for (const { index, reason } of report.skipped) {
      console.log(`    - ${describeIndex(index)}: ${reason}`);
    }
  }

  if (report.conflicts.length > 0) {
    console.log("  duplicados encontrados (no se modificó ningún documento):");
    for (const conflict of report.conflicts) {
      console.log(
        `    - ${conflict.collection} ${conflict.indexName}: ${conflict.value} (${conflict.count} documentos)`
      );
    }
  }
}

async function main(): Promise<void> {
  await ensureProviderServiceIndexes();
  console.log("Índices de providerServices listos:");
  console.log("  { providerId: 1, serviceId: 1 } unique");
  console.log("  { serviceId: 1 }");

  const report = await ensureDocumentedIndexes();
  printReport(report);

  if (report.skipped.length > 0) {
    console.error(
      "Algunos índices no se pudieron crear. Revisa los motivos anteriores."
    );
    process.exitCode = 1;
  }
}

main()
  .then(closeMongoConnection)
  .catch(async (error: unknown) => {
    console.error("No se pudieron crear los índices:", error);
    process.exitCode = 1;
    await closeMongoConnection();
  });
