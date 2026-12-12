"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";

import CalendarDays from "@/components/icons/calendar-days";
import MapPin from "@/components/icons/map-pin";
import ShieldCheck from "@/components/icons/shield-check";
import Stethoscope from "@/components/icons/stethoscope";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select, { type SelectOption } from "@/components/ui/Select";
import { fetchPets } from "@/lib/pets-api";
import {
  getSurgeryRequestTransitions,
  MAX_SURGERY_NOTES,
  SURGERY_STATUS_BADGE,
  SURGERY_STATUS_LABELS,
  validateSurgeryRequestForm,
  type SurgeryOffering,
  type SurgeryRequest,
  type SurgeryRequestFormErrors,
  type SurgeryRequestFormValues,
} from "@/lib/surgeries";
import {
  cancelSurgeryRequest,
  createSurgeryOffering,
  createSurgeryRequest,
  createSurgerySlot,
  fetchSurgeryCatalog,
  fetchSurgeryRequests,
  updateSurgeryRequest,
} from "@/lib/surgeries-api";
import type { Pet } from "@/lib/pets";

const EMPTY_FORM: SurgeryRequestFormValues = {
  petId: "",
  offeringId: "",
  slotId: "",
  notes: "",
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "No pudimos completar la operación. Inténtalo de nuevo.";
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function slotOptions(offering?: SurgeryOffering): SelectOption[] {
  return (
    offering?.availableSlots.map((slot) => ({
      value: slot.id,
      label: formatDateTime(slot.startsAt),
    })) ?? []
  );
}

export default function SurgeryProgram() {
  const [offerings, setOfferings] = useState<SurgeryOffering[]>([]);
  const [ownedOfferingIds, setOwnedOfferingIds] = useState<string[]>([]);
  const [requests, setRequests] = useState<SurgeryRequest[]>([]);
  const [pets, setPets] = useState<Pet[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [petsError, setPetsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestValues, setRequestValues] =
    useState<SurgeryRequestFormValues>(EMPTY_FORM);
  const [requestErrors, setRequestErrors] =
    useState<SurgeryRequestFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [offeringName, setOfferingName] = useState("");
  const [offeringDescription, setOfferingDescription] = useState("");
  const [offeringPrice, setOfferingPrice] = useState("");
  const [slotOfferingId, setSlotOfferingId] = useState("");
  const [slotDateTime, setSlotDateTime] = useState("");
  const [rescheduleSlotIds, setRescheduleSlotIds] = useState<
    Record<string, string>
  >({});

  const selectedOffering = offerings.find(
    (offering) => offering.id === requestValues.offeringId
  );
  const providerOfferings = useMemo(
    () => offerings.filter((offering) => ownedOfferingIds.includes(offering.id)),
    [offerings, ownedOfferingIds]
  );
  const petOptions = useMemo(
    () => pets.map((pet) => ({ value: pet.id, label: pet.name })),
    [pets]
  );
  const offeringOptions = useMemo(
    () =>
      offerings.map((offering) => ({
        value: offering.id,
        label: `${offering.procedureName} · ${offering.provider.name}`,
      })),
    [offerings]
  );
  const providerOfferingOptions = useMemo(
    () =>
      providerOfferings.map((offering) => ({
        value: offering.id,
        label: offering.procedureName,
      })),
    [providerOfferings]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setPetsError(null);

    try {
      const [catalog, requestData] = await Promise.all([
        fetchSurgeryCatalog(),
        fetchSurgeryRequests(),
      ]);
      const providerMode = catalog.canManage && requestData.canManage;

      setOfferings(catalog.offerings);
      setOwnedOfferingIds(catalog.ownedOfferingIds);
      setRequests(requestData.requests);
      setCanManage(providerMode);

      if (providerMode) {
        setPets([]);
      } else {
        try {
          setPets(await fetchPets());
        } catch (error) {
          setPetsError(getErrorMessage(error));
        }
      }
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  function updateRequestValues(patch: Partial<SurgeryRequestFormValues>) {
    setRequestValues((current) => ({ ...current, ...patch }));
    setRequestErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as (keyof SurgeryRequestFormValues)[]) {
        delete next[key];
      }
      return next;
    });
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateSurgeryRequestForm(requestValues);
    setRequestErrors(errors);
    setActionError(null);
    setNotice(null);

    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await createSurgeryRequest({
        petId: requestValues.petId,
        offeringId: requestValues.offeringId,
        slotId: requestValues.slotId,
        ...(requestValues.notes.trim()
          ? { notes: requestValues.notes.trim() }
          : {}),
      });
      setRequestValues(EMPTY_FORM);
      setNotice(
        "Solicitud enviada. El horario queda pendiente de revisión y confirmación del proveedor."
      );
      await reload();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelRequest(requestId: string) {
    setActiveActionId(requestId);
    setActionError(null);
    setNotice(null);
    try {
      await cancelSurgeryRequest(requestId);
      setNotice("La solicitud fue cancelada.");
      await reload();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setActiveActionId(null);
    }
  }

  async function updateProviderRequest(
    request: SurgeryRequest,
    status: SurgeryRequest["status"]
  ) {
    const slotId = rescheduleSlotIds[request.id];
    if (status === "rescheduled" && !slotId) {
      setActionError("Selecciona un nuevo horario antes de reprogramar.");
      return;
    }

    setActiveActionId(request.id);
    setActionError(null);
    setNotice(null);
    try {
      await updateSurgeryRequest(request.id, {
        status,
        ...(status === "rescheduled" && slotId ? { slotId } : {}),
      });
      setNotice(`Solicitud actualizada: ${SURGERY_STATUS_LABELS[status]}.`);
      await reload();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setActiveActionId(null);
    }
  }

  async function submitOffering(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);

    const price = offeringPrice.trim() ? Number(offeringPrice) : undefined;
    if (
      offeringPrice.trim() &&
      (price === undefined || !Number.isFinite(price) || price < 0)
    ) {
      setActionError("Escribe un precio estimado válido o deja el campo vacío.");
      return;
    }

    setSubmitting(true);
    try {
      await createSurgeryOffering({
        procedureName: offeringName,
        description: offeringDescription,
        ...(price !== undefined ? { estimatedPrice: price } : {}),
      });
      setOfferingName("");
      setOfferingDescription("");
      setOfferingPrice("");
      setNotice("Procedimiento publicado en el catálogo.");
      await reload();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitSlot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    const startsAt = new Date(slotDateTime);
    if (!slotOfferingId || Number.isNaN(startsAt.getTime())) {
      setActionError("Selecciona un procedimiento y una fecha con horario.");
      return;
    }
    if (startsAt.getTime() <= Date.now()) {
      setActionError("El horario debe ser futuro.");
      return;
    }

    setSubmitting(true);
    try {
      await createSurgerySlot({
        offeringId: slotOfferingId,
        startsAt: startsAt.toISOString(),
      });
      setSlotDateTime("");
      setNotice("Horario publicado y disponible para solicitudes.");
      await reload();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 xl:gap-8">
      <header className="flex flex-col gap-3">
        <p className="text-eyebrow font-bold uppercase text-primary-600">
          Servicios veterinarios
        </p>
        <h1 className="text-h2 font-bold text-primary-500">
          Cirugías Programadas
        </h1>
        <p className="max-w-3xl text-description text-secondary">
          Consulta procedimientos y horarios publicados por proveedores. Toda
          solicitud queda pendiente de revisión; el proveedor determina la fecha
          definitiva y la autorización del procedimiento.
        </p>
      </header>

      <div className="flex items-start gap-3 rounded-card border border-border bg-surface p-4">
        <ShieldCheck
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-primary-600"
        />
        <p className="text-support text-secondary">
          PetCare no ofrece diagnósticos ni recomendaciones quirúrgicas
          automáticas. Comparte únicamente la información necesaria para que el
          proveedor se comunique contigo.
        </p>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-input border border-accent bg-accent-soft p-4 text-control-sm text-accent-strong"
        >
          <p>{loadError}</p>
          <Button
            type="secondary"
            label="Reintentar"
            onClick={() => void reload()}
          />
        </div>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="rounded-input border border-accent bg-accent-soft p-3 text-control-sm text-accent-strong"
        >
          {actionError}
        </p>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="rounded-input border border-border bg-chip p-3 text-control-sm text-primary-600"
        >
          {notice}
        </p>
      ) : null}

      {canManage ? (
        <section
          aria-labelledby="provider-tools-title"
          className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2"
        >
          <form
            onSubmit={submitOffering}
            className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
          >
            <div>
              <h2
                id="provider-tools-title"
                className="text-form-title font-bold text-primary-500"
              >
                Publicar procedimiento
              </h2>
              <p className="mt-1 text-support text-secondary">
                Describe el servicio ofrecido; no incluyas recomendaciones
                clínicas.
              </p>
            </div>
            <Input
              label="Nombre del procedimiento"
              value={offeringName}
              onChange={setOfferingName}
              required
              maxLength={100}
            />
            <Input
              label="Descripción"
              value={offeringDescription}
              onChange={setOfferingDescription}
              required
              maxLength={500}
              textarea
            />
            <Input
              label="Precio estimado (opcional)"
              type="number"
              value={offeringPrice}
              onChange={setOfferingPrice}
              placeholder="COP"
            />
            <Button
              label="Publicar procedimiento"
              submit
              state={submitting ? "loading" : "default"}
            />
          </form>

          <form
            onSubmit={submitSlot}
            className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
          >
            <div>
              <h2 className="text-form-title font-bold text-primary-500">
                Publicar horarios
              </h2>
              <p className="mt-1 text-support text-secondary">
                Solo se muestran fechas y horas concretas registradas por tu
                proveedor.
              </p>
            </div>
            <Select
              label="Procedimiento"
              options={providerOfferingOptions}
              value={slotOfferingId}
              onChange={setSlotOfferingId}
              placeholder="Selecciona un procedimiento"
              required
              disabled={providerOfferingOptions.length === 0}
            />
            {providerOfferingOptions.length === 0 ? (
              <p className="text-note text-secondary">
                Publica un procedimiento antes de agregar horarios.
              </p>
            ) : null}
            <Input
              label="Fecha y hora"
              type="datetime-local"
              value={slotDateTime}
              onChange={setSlotDateTime}
              required
            />
            <Button
              label="Publicar horario"
              submit
              state={
                submitting || providerOfferingOptions.length === 0
                  ? "disabled"
                  : "default"
              }
            />
          </form>
        </section>
      ) : null}

      <section aria-labelledby="surgery-catalog-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="surgery-catalog-title"
              className="text-category-title font-bold text-primary-500"
            >
              Procedimientos disponibles
            </h2>
            <p className="mt-1 text-support text-secondary">
              {offerings.length}{" "}
              {offerings.length === 1 ? "procedimiento publicado" : "procedimientos publicados"}
            </p>
          </div>
          {loading ? (
            <span className="text-note text-secondary" aria-live="polite">
              Actualizando catálogo…
            </span>
          ) : null}
        </div>

        {!loading && offerings.length === 0 && !loadError ? (
          <div className="flex flex-col items-start gap-3 rounded-card-lg border border-border bg-surface p-6">
            <Stethoscope aria-hidden="true" className="size-7 text-primary-600" />
            <p className="text-control-sm font-bold text-primary-500">
              Aún no hay procedimientos publicados
            </p>
            <p className="text-support text-secondary">
              Cuando un proveedor publique procedimientos y horarios reales,
              aparecerán aquí para solicitar una revisión.
            </p>
          </div>
        ) : null}

        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
          {offerings.map((offering) => (
            <article
              key={offering.id}
              className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-chip bg-chip text-primary-600">
                  <Stethoscope aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-control-sm font-bold text-primary-500">
                    {offering.procedureName}
                  </h3>
                  <p className="mt-1 text-support text-secondary">
                    {offering.provider.name}
                  </p>
                  {offering.provider.city ? (
                    <p className="mt-1 flex items-center gap-1.5 text-note text-secondary">
                      <MapPin aria-hidden="true" className="size-3.5 text-primary-600" />
                      {offering.provider.city}
                    </p>
                  ) : null}
                </div>
                <Badge type={offering.availableSlots.length ? "success" : "disabled"}>
                  {offering.availableSlots.length
                    ? `${offering.availableSlots.length} horarios`
                    : "Sin horarios"}
                </Badge>
              </div>

              <p className="text-support text-secondary">{offering.description}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <p className="text-control-sm font-bold text-primary-500">
                  {offering.estimatedPrice !== undefined
                    ? `Estimado: ${formatPrice(offering.estimatedPrice)}`
                    : "Precio a consultar"}
                </p>
                {!canManage ? (
                  <Button
                    type="secondary"
                    label="Solicitar"
                    onClick={() => {
                      setRequestValues((current) => ({
                        ...current,
                        offeringId: offering.id,
                        slotId: "",
                      }));
                      setRequestErrors({});
                      setNotice(null);
                    }}
                    state={
                      offering.availableSlots.length === 0
                        ? "disabled"
                        : "default"
                    }
                  />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      {!canManage ? (
        <section
          aria-labelledby="surgery-request-title"
          className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]"
        >
          <form
            onSubmit={submitRequest}
            className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
          >
            <div>
              <h2
                id="surgery-request-title"
                className="text-form-title font-bold text-primary-500"
              >
                Solicitar una cirugía
              </h2>
              <p className="mt-1 text-support text-secondary">
                La solicitud no confirma la cirugía ni la autorización
                veterinaria.
              </p>
            </div>

            {petsError ? (
              <div role="alert" className="flex flex-col items-start gap-3">
                <p className="text-support text-accent-strong">{petsError}</p>
                <Button
                  type="secondary"
                  label="Volver a cargar mascotas"
                  onClick={() => void reload()}
                />
              </div>
            ) : null}

            {pets.length === 0 && !loading && !petsError ? (
              <div className="rounded-input border border-border bg-surface-muted p-4">
                <p className="text-control-sm font-bold text-primary-500">
                  Registra una mascota para continuar
                </p>
                <Link
                  href="/my-pets"
                  className="mt-2 inline-flex text-support font-bold text-primary-600 underline"
                >
                  Ir a Mis mascotas
                </Link>
              </div>
            ) : (
              <>
                <Select
                  label="Mascota"
                  options={petOptions}
                  value={requestValues.petId}
                  onChange={(petId) => updateRequestValues({ petId })}
                  placeholder="Selecciona una mascota"
                  error={requestErrors.petId}
                  required
                  disabled={loading || pets.length === 0}
                />
                <Select
                  label="Procedimiento"
                  options={offeringOptions}
                  value={requestValues.offeringId}
                  onChange={(offeringId) =>
                    updateRequestValues({ offeringId, slotId: "" })
                  }
                  placeholder="Selecciona un procedimiento"
                  error={requestErrors.offeringId}
                  required
                  disabled={offerings.length === 0}
                />
                <Select
                  label="Horario disponible"
                  options={slotOptions(selectedOffering)}
                  value={requestValues.slotId}
                  onChange={(slotId) => updateRequestValues({ slotId })}
                  placeholder="Selecciona fecha y hora"
                  error={requestErrors.slotId}
                  required
                  disabled={!selectedOffering || selectedOffering.availableSlots.length === 0}
                />
                {selectedOffering &&
                selectedOffering.availableSlots.length === 0 ? (
                  <p className="text-note text-secondary">
                    Este proveedor no tiene horarios publicados para este
                    procedimiento.
                  </p>
                ) : null}
                <Input
                  label="Observaciones opcionales (sin diagnósticos ni datos clínicos innecesarios)"
                  value={requestValues.notes}
                  onChange={(notes) => updateRequestValues({ notes })}
                  error={requestErrors.notes}
                  maxLength={MAX_SURGERY_NOTES}
                  hint={`${requestValues.notes.length} / ${MAX_SURGERY_NOTES} caracteres`}
                  textarea
                />
                <Button
                  label="Enviar solicitud"
                  submit
                  state={submitting ? "loading" : "default"}
                />
              </>
            )}
          </form>

          <section
            aria-labelledby="my-surgery-requests-title"
            className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
          >
            <div>
              <h2
                id="my-surgery-requests-title"
                className="text-category-title font-bold text-primary-500"
              >
                Mis solicitudes
              </h2>
              <p className="mt-1 text-support text-secondary">
                Revisa aquí las respuestas del proveedor.
              </p>
            </div>
            {requests.length === 0 ? (
              <p className="rounded-input bg-surface-muted p-4 text-support text-secondary">
                Aún no tienes solicitudes de cirugía.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {requests.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    loading={activeActionId === request.id}
                    onCancel={() => void cancelRequest(request.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </section>
      ) : (
        <section
          aria-labelledby="provider-requests-title"
          className="flex min-w-0 flex-col gap-4 rounded-card-lg border border-border bg-surface p-5 shadow-card xl:p-6"
        >
          <div>
            <h2
              id="provider-requests-title"
              className="text-category-title font-bold text-primary-500"
            >
              Solicitudes de mi proveedor
            </h2>
            <p className="mt-1 text-support text-secondary">
              Revisa las solicitudes y actualiza la programación según tu
              valoración veterinaria.
            </p>
          </div>
          {requests.length === 0 ? (
            <p className="rounded-input bg-surface-muted p-4 text-support text-secondary">
              No hay solicitudes para este proveedor.
            </p>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
              {requests.map((request) => (
                <ProviderRequestCard
                  key={request.id}
                  request={request}
                  offerings={offerings}
                  selectedSlotId={rescheduleSlotIds[request.id] ?? ""}
                  loading={activeActionId === request.id}
                  onSelectSlot={(slotId) =>
                    setRescheduleSlotIds((current) => ({
                      ...current,
                      [request.id]: slotId,
                    }))
                  }
                  onUpdate={(status) =>
                    void updateProviderRequest(request, status)
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function RequestCard({
  request,
  loading,
  onCancel,
}: {
  request: SurgeryRequest;
  loading: boolean;
  onCancel: () => void;
}) {
  const canCancel =
    request.status !== "completed" && request.status !== "cancelled";

  return (
    <article className="flex flex-col gap-2 rounded-input border border-border p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-control-sm font-bold text-primary-500">
          {request.procedureName}
        </h3>
        <Badge type={SURGERY_STATUS_BADGE[request.status]}>
          {SURGERY_STATUS_LABELS[request.status]}
        </Badge>
      </div>
      <p className="text-note text-secondary">
        {request.petName} · {request.providerName}
      </p>
      <p className="flex items-center gap-1.5 text-note text-secondary">
        <CalendarDays aria-hidden="true" className="size-4 text-primary-600" />
        {formatDateTime(request.scheduledAt)}
      </p>
      {request.status === "pending_review" ? (
        <p className="text-note text-secondary">
          El horario todavía requiere confirmación del proveedor.
        </p>
      ) : null}
      {canCancel ? (
        <Button
          type="secondary"
          label="Cancelar solicitud"
          onClick={onCancel}
          state={loading ? "loading" : "default"}
          className="self-start"
        />
      ) : null}
    </article>
  );
}

function ProviderRequestCard({
  request,
  offerings,
  selectedSlotId,
  loading,
  onSelectSlot,
  onUpdate,
}: {
  request: SurgeryRequest;
  offerings: SurgeryOffering[];
  selectedSlotId: string;
  loading: boolean;
  onSelectSlot: (slotId: string) => void;
  onUpdate: (status: SurgeryRequest["status"]) => void;
}) {
  const offering = offerings.find((item) => item.id === request.offeringId);
  const transitions = getSurgeryRequestTransitions(request.status).filter(
    (status) => status !== request.status
  );
  const canReschedule = transitions.includes("rescheduled");

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-input border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-control-sm font-bold text-primary-500">
          {request.procedureName}
        </h3>
        <Badge type={SURGERY_STATUS_BADGE[request.status]}>
          {SURGERY_STATUS_LABELS[request.status]}
        </Badge>
      </div>
      <p className="text-note text-secondary">
        Mascota: {request.petName} · {formatDateTime(request.scheduledAt)}
      </p>
      {request.notes ? (
        <p className="rounded-input bg-surface-muted p-3 text-support text-secondary">
          Observaciones: {request.notes}
        </p>
      ) : null}
      {canReschedule ? (
        <Select
          label="Nuevo horario (para reprogramar)"
          options={slotOptions(offering)}
          value={selectedSlotId}
          onChange={onSelectSlot}
          placeholder="Selecciona otro horario"
          disabled={!offering || offering.availableSlots.length === 0}
        />
      ) : null}
      {transitions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {transitions.map((status) => (
            <Button
              key={status}
              type={status === "cancelled" ? "secondary" : "default"}
              label={SURGERY_STATUS_LABELS[status]}
              onClick={() => onUpdate(status)}
              state={
                loading ||
                (status === "rescheduled" && !selectedSlotId)
                  ? "disabled"
                  : "default"
              }
              className="text-note"
            />
          ))}
        </div>
      ) : (
        <p className="text-note text-secondary">
          Esta solicitud ya no admite cambios.
        </p>
      )}
      {!offering && canReschedule ? (
        <p className="text-note text-secondary">
          No hay horarios disponibles para reprogramar esta solicitud.
        </p>
      ) : null}
    </article>
  );
}
