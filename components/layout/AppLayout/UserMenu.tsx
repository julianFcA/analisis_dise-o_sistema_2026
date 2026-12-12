"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import ChevronRight from "@/components/icons/chevron-right";
import Avatar from "@/components/ui/Avatar";
import type { PublicUser } from "@/lib/auth/public-user";
import type { UserRole } from "@/lib/models";

/** Etiquetas visibles para las cuentas propietarias y proveedoras. */
const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Propietario",
  provider: "Proveedor",
};

/** Iniciales para el avatar: primera letra del nombre y del último apellido. */
export function getUserInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return "";

  const first = words[0]?.charAt(0) ?? "";
  const last =
    words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? "") : "";

  return `${first}${last}`.toUpperCase();
}

/** Avatar del usuario: imagen si existe `avatarUrl`, iniciales si no. */
export function UserAvatar({ user }: { user: PublicUser }) {
  if (user.avatarUrl) {
    return (
      <Image
        src={user.avatarUrl}
        alt=""
        width={40}
        height={40}
        unoptimized
        className="size-10 shrink-0 rounded-full object-cover"
      />
    );
  }

  return <Avatar size={40} initials={getUserInitials(user.name)} />;
}

/**
 * Bloque de perfil del Aside con el usuario autenticado.
 *
 * Mantiene la fila del diseño (avatar + nombre + rol + chevron) y añade un
 * menú mínimo con el correo y la acción de cerrar sesión. La sesión vive solo
 * en la cookie HTTP-only: no hay estado global ni almacenamiento en cliente.
 */
export default function UserMenu({ user }: { user: PublicUser }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });

      if (!response.ok) {
        setLoggingOut(false);
        return;
      }

      setOpen(false);
      router.replace("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {open ? (
        <div
          role="menu"
          aria-label="Menú de cuenta"
          className="absolute inset-x-0 bottom-full mb-2 rounded-card border border-surface-muted bg-surface p-1.5 shadow-card"
        >
          <p className="truncate px-2.5 py-1.5 text-note text-secondary">
            {user.email}
          </p>

          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full rounded-button px-2.5 py-2 text-left text-control-sm font-bold text-accent-strong transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-70"
          >
            {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-3 border-t border-white/13 pt-4 text-left transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
      >
        <UserAvatar user={user} />

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-control-sm font-bold text-surface">
            {user.name}
          </span>
          <span className="truncate text-note text-footer-text">
            {ROLE_LABELS[user.role]}
          </span>
        </span>

        <ChevronRight
          aria-hidden="true"
          className={[
            "size-4 shrink-0 text-footer-text transition-transform",
            open ? "-rotate-90" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        />
      </button>
    </div>
  );
}
