import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Stethoscope from "@/components/icons/stethoscope";
import ServicesHeader from "@/components/services/ServicesHeader/ServicesHeader";
import ServicesExplorer from "@/components/services/ServicesExplorer/ServicesExplorer";
import ServicesInfo from "@/components/services/ServicesInfo/ServicesInfo";

export const metadata: Metadata = {
  title: "Servicios · PetCare",
};

/**
 * Catálogo de servicios de la aplicación autenticada (`/services`): encabezado,
 * categorías, filtros, grid, ordenamiento y paginación sobre el catálogo real
 * de MongoDB (`GET /api/services`).
 *
 * Solo composición: el shell (Aside + Navbar + main) lo aporta `AppLayout`
 * (`app/(app)/layout.tsx`) y la lógica de carga y filtrado vive en
 * `components/services/`. El límite de `Suspense` es necesario porque
 * `ServicesExplorer` lee `?q=` con `useSearchParams` (Next 16 + Cache
 * Components).
 */
export default function ServicesPage() {
  return (
    <div className="flex min-w-0 flex-col gap-6 xl:gap-8">
      <ServicesHeader />

      <Link
        href="/services/surgeries"
        className="flex flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card transition-colors hover:border-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:flex-row sm:items-center sm:justify-between xl:p-6"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-chip bg-chip text-primary-600">
            <Stethoscope aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-control-sm font-bold text-primary-500">
              Cirugías Programadas
            </span>
            <span className="text-support text-secondary">
              Consulta procedimientos, proveedores y horarios publicados.
            </span>
          </span>
        </span>
        <span className="text-control-sm font-bold text-primary-600">
          Ver cirugías <span aria-hidden="true">→</span>
        </span>
      </Link>

      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="min-h-[420px] rounded-card-lg border border-border bg-surface"
          />
        }
      >
        <ServicesExplorer />
      </Suspense>

      <ServicesInfo />
    </div>
  );
}
