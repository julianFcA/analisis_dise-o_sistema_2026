"use client";

import type { ComponentType, ReactNode, SVGProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Aside from "@/components/ui/Aside/Aside";
import NavBar from "@/components/ui/NavBar/NavBar";
import NavigationItem from "@/components/ui/NavigationItem/NavigationItem";
import Button from "@/components/ui/Button";
import PawPrint from "@/components/icons/paw-print";
import HouseHeart from "@/components/icons/house-heart";
import Footprints from "@/components/icons/footprints";
import ClipboardList from "@/components/icons/clipboard-list";
import Heart from "@/components/icons/heart";
import Bell from "@/components/icons/bell";
import Moon from "@/components/icons/moon";
import AppSearchForm from "@/components/layout/AppLayout/AppSearchForm";
import type { PublicUser } from "@/lib/auth/public-user";
import { useServiceRequests } from "@/lib/service-requests-context";

import UserMenu, { UserAvatar } from "./UserMenu";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** Item de la navegación lateral de la app interna. */
interface AppNavItem {
  label: string;
  icon: IconComponent;
  href: string;
}

/* Navegación visible del shell autenticado. Las rutas sin página quedan como
   ancla estructural; el estado activo se calcula con la ruta actual. */
const APP_NAV_ITEMS: readonly AppNavItem[] = [
  { label: "Inicio", icon: HouseHeart, href: "/dashboard" },
  { label: "Mis mascotas", icon: Footprints, href: "/my-pets" },
  { label: "Solicitudes", icon: ClipboardList, href: "/requests" },
  { label: "Servicios", icon: Heart, href: "/services" },
];

export interface AppLayoutProps {
  /** Usuario autenticado, validado por `app/(app)/layout.tsx`. */
  user: PublicUser;
  /** Contenido de la página autenticada. */
  children?: ReactNode;
}

/**
 * Layout base de la aplicación autenticada: `Aside` oscuro a la izquierda,
 * `NavBar` superior y `<main>` con el contenido de la ruta.
 *
 * Solo estructura global (sombreado/bordes/tokens del design system): no
 * contiene contenido de Dashboard ni datos. El usuario autenticado llega como
 * prop desde el layout del servidor; las páginas internas se pintan mediante
 * `children`.
 *
 * Desktop/Tablet (`md`+): Aside fijo de 256px a toda altura (`sticky`), Navbar
 * a la derecha ocupando el ancho restante y contenido con padding 24 → 48.
 * Mobile: el Aside se oculta (no hay drawer definido todavía) y el Navbar
 * conserva búsqueda + acciones sin overflow horizontal.
 */
export default function AppLayout({ user, children }: AppLayoutProps) {
  const pathname = usePathname();
  /* Badge de "Solicitudes": pendientes + confirmadas reales. Mientras carga o
     si la consulta falla no se pinta (el Badge no existe con valor 0). */
  const { activeCount, loading, error } = useServiceRequests();
  const requestsCount = loading || error ? null : activeCount;

  return (
    <div className="flex min-h-screen bg-surface-muted">
      <Aside
        label="Navegación de PetCare"
        className={[
          "w-50 lg:w-64 shrink-0 flex-col gap-8 px-4 py-6",
          "bg-primary-500",
          "max-md:hidden md:sticky md:top-0 md:h-screen",
        ].join(" ")}
      >
        {/* Identidad PetCare. */}
        <Link
          href="/"
          className="flex items-center gap-2.5 px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
        >
          <span className="flex size-9 items-center justify-center rounded-emblem bg-surface text-primary-600">
            <PawPrint aria-hidden="true" className="size-5.25" />
          </span>
          <span className="text-brand font-extrabold text-surface">PetCare</span>
        </Link>

        {/* Navegación lateral. */}
        <nav aria-label="Secciones de la aplicación">
          <ul className="flex flex-col gap-1">
            {APP_NAV_ITEMS.map(({ label, icon: Icon, href }) => (
              <li key={label}>
                <NavigationItem
                  label={label}
                  href={href}
                  active={pathname === href || pathname.startsWith(`${href}/`)}
                  tone="on-primary"
                  icon={<Icon aria-hidden="true" className="size-5" />}
                  trailing={
                    href === "/requests" && requestsCount ? (
                      <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-badge font-bold text-surface">
                        {requestsCount}
                      </span>
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        </nav>

        {/* Soporte + perfil, anclados al pie del Aside. */}
        <div className="mt-auto flex flex-col gap-4">
          <div className="flex flex-col gap-2.5 rounded-card border border-white/15 p-4">
            <span className="flex size-9 items-center justify-center rounded-emblem bg-accent-soft text-accent">
              <Heart aria-hidden="true" className="size-[18px]" />
            </span>
            <p className="text-nav font-bold text-surface">¿Necesitas ayuda?</p>
            <p className="text-note text-footer-text">
              Nuestro equipo está disponible para orientarte.
            </p>
            <a
              href="#"
              className="text-note font-bold text-surface transition-colors hover:text-footer-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
            >
              Hablar con soporte
            </a>
          </div>

          <UserMenu user={user} />
        </div>
      </Aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <NavBar
          fullWidth
          className="sticky top-0 z-50"
          start={<AppSearchForm />}
          actions={
            <div className="flex shrink-0 items-center gap-3">
              <Button
                className="h-10 w-10 px-0"
                type="secondary"
                showText={false}
                label="Cambiar tema"
                leftIcon={<Moon aria-hidden="true" className="size-5" />}
              />
              <Button
                className="h-10 w-10 px-0"
                type="secondary"
                showText={false}
                label="Notificaciones"
                leftIcon={<Bell aria-hidden="true" className="size-5" />}
              />
              <UserAvatar user={user} />
            </div>
          }
        />

        <main className="min-w-0 flex-1 p-6 xl:p-12">{children}</main>
      </div>
    </div>
  );
}
