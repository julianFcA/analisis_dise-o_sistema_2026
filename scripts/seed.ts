/**
 * Seed del catálogo maestro de PetCare: `Service`, `Provider` y
 * `ProviderService` (ver `docs/database.md` §3.2, §11 y §16).
 *
 * Los tres son datos maestros administrados exclusivamente por seed; no existe
 * CRUD administrativo desde la aplicación. `ServiceRequest` no forma parte del
 * seed porque es una entidad dinámica del flujo de solicitudes.
 *
 * Se ejecuta con `npm run seed` (`scripts/seed.mjs` arranca este archivo con el
 * alias `@/` y `getDatabase()` reutiliza la única conexión de
 * `lib/mongodb.ts`). No crea índices: los índices documentados en
 * `docs/database.md` §12 son una tarea aparte.
 *
 * Idempotente: se puede ejecutar varias veces sin duplicar registros. Las
 * claves naturales son `services.name` y `providers.name`, y la combinación
 * `providerId + serviceId` para las relaciones. Ningún registro se elimina:
 * los que dejan de formar parte del seed quedan intactos (no hay política de
 * desactivación automática).
 */
import { ObjectId } from "mongodb";

import {
  PROVIDERS_COLLECTION,
  PROVIDER_SERVICES_COLLECTION,
  SERVICES_COLLECTION,
  type ProviderDocument,
  type ProviderServiceDocument,
  type ServiceDocument,
} from "@/lib/models";
import { getDatabase } from "@/lib/repositories/database";
import { closeMongoConnection } from "@/lib/mongodb";

/**
 * Categorías del catálogo del frontend (`lib/services.ts`,
 * `SERVICE_CATEGORIES`). Se repiten aquí como unión de literales, y no se
 * importan desde `lib/services`, para que la herramienta de seed no dependa de
 * código de UI. Una categoría que no exista en el catálogo falla en `tsc`.
 */
type ServiceCategory =
  | "Veterinaria"
  | "Peluquería"
  | "Paseo"
  | "Entrenamiento"
  | "Cuidado Temporal";

/** Documento de seed de `services` (`_id`, `active` y fechas los pone el seed). */
type SeedService = Omit<
  ServiceDocument,
  "_id" | "active" | "createdAt" | "updatedAt" | "category"
> & { category: ServiceCategory };

/** Documento de seed de `providers` (`_id`, `active` y fechas los pone el seed). */
type SeedProvider = Omit<
  ProviderDocument,
  "_id" | "active" | "createdAt" | "updatedAt"
>;

/**
 * Catálogo maestro de servicios. Los nombres y categorías siguen el catálogo
 * del frontend (`data/services.json` / `lib/services.ts`): se reutiliza un
 * servicio por concepto y nunca se duplica un servicio por proveedor.
 */
const SERVICES_SEED: readonly SeedService[] = [
  {
    name: "Consulta veterinaria integral",
    description:
      "Revisión general, medicina preventiva y seguimiento del estado de salud de la mascota.",
    category: "Veterinaria",
    imageUrl: "/images/consulta.png",
    durationMinutes: 45,
    price: 50000,
  },
  {
    name: "Vacunación y prevención",
    description:
      "Esquema de vacunación completo con recordatorios de las siguientes dosis.",
    category: "Veterinaria",
    imageUrl: "/images/consulta.png",
    durationMinutes: 30,
    price: 65000,
  },
  {
    name: "Ecografía y diagnóstico",
    description:
      "Imagen diagnóstica para confirmar un diagnóstico y dar seguimiento al tratamiento.",
    category: "Veterinaria",
    imageUrl: "/images/consulta.png",
    durationMinutes: 40,
    price: 85000,
  },
  {
    name: "Desparasitación interna",
    description:
      "Control de parásitos internos con dosis ajustada al peso de la mascota.",
    category: "Veterinaria",
    imageUrl: "/images/consulta.png",
    durationMinutes: 20,
    price: 35000,
  },
  {
    name: "Baño y corte completo",
    description:
      "Baño, secado y corte adaptados a la raza y al tipo de pelaje.",
    category: "Peluquería",
    imageUrl: "/images/shower.png",
    durationMinutes: 90,
    price: 70000,
  },
  {
    name: "Baño medicado",
    description:
      "Baño con productos dermatológicos para pieles sensibles o con tratamiento.",
    category: "Peluquería",
    imageUrl: "/images/shower.png",
    durationMinutes: 60,
    price: 60000,
  },
  {
    name: "Spa completo para mascotas",
    description:
      "Baño, corte, deslanado y cuidado de patas y oídos en una sola sesión.",
    category: "Peluquería",
    imageUrl: "/images/shower.png",
    durationMinutes: 120,
    price: 120000,
  },
  {
    name: "Paseo diario de 60 minutos",
    description:
      "Paseo individual o en grupo pequeño, supervisado y con reporte del recorrido.",
    category: "Paseo",
    imageUrl: "/images/paseo.png",
    durationMinutes: 60,
    price: 25000,
  },
  {
    name: "Paseo corto de 30 minutos",
    description:
      "Salida breve para cubrir las necesidades diarias de la mascota.",
    category: "Paseo",
    imageUrl: "/images/paseo.png",
    durationMinutes: 30,
    price: 15000,
  },
  {
    name: "Adiestramiento canino básico",
    description:
      "Obediencia básica y manejo en casa con refuerzo positivo.",
    category: "Entrenamiento",
    imageUrl: "/images/service-1.png",
    durationMinutes: 60,
    price: 90000,
  },
  {
    name: "Educación positiva",
    description:
      "Sesiones para corregir conductas no deseadas con refuerzo positivo.",
    category: "Entrenamiento",
    imageUrl: "/images/service-1.png",
    durationMinutes: 45,
    price: 75000,
  },
  {
    name: "Guardería por día",
    description:
      "Estancia diurna con juego, descanso y alimentación supervisada.",
    category: "Cuidado Temporal",
    imageUrl: "/images/service-2.png",
    durationMinutes: 480,
    price: 55000,
  },
  {
    name: "Cuidado en casa del pet sitter",
    description:
      "Visitas en el domicilio del propietario para alimentar y acompañar a la mascota.",
    category: "Cuidado Temporal",
    imageUrl: "/images/service-3.png",
    durationMinutes: 60,
    price: 45000,
  },
];

/**
 * Proveedores iniciales. Se reutilizan los proveedores del catálogo del
 * frontend (`data/services.json`): nombre, ciudad, dirección, calificación y
 * número de reseñas salen de esos datos. `businessName` es el nombre
 * comercial (corto, coherente con `name`) que muestra la UI del catálogo de
 * ofertas.
 *
 * Datos de demostración del prototipo académico: verificación, estadísticas,
 * agenda, horarios, contacto, redes y acceso son ficticios, pero coherentes
 * con la categoría y los servicios de cada proveedor. No describen negocios
 * reales.
 */
const PROVIDERS_SEED: readonly SeedProvider[] = [
  {
    name: "Clínica Veterinaria Oliva",
    businessName: "Clínica Oliva",
    description:
      "Atención cercana y medicina preventiva para perros y gatos, con seguimiento de cada tratamiento.",
    address: "Calle 85 #12-34",
    city: "Bogotá",
    imageUrl: "/images/provider.png",
    rating: 4.9,
    reviewCount: 128,
    verified: true,
    stats: [
      { value: "12+", label: "años de experiencia" },
      { value: "3.500+", label: "mascotas atendidas" },
      { value: "98 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 2 h",
    openingHours: [
      { days: "Lunes a viernes", hours: "08:00–19:00" },
      { days: "Sábados", hours: "09:00–14:00" },
      { days: "Domingos", hours: "Cerrado" },
    ],
    openingHoursNote:
      "Atendemos con cita previa para reducir las esperas.",
    phone: "+57 601 742 1830",
    email: "hola@clinicaoliva.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/clinicaoliva.demo" },
      { label: "Facebook", href: "https://facebook.com/clinicaoliva.demo" },
    ],
    visitInfo: [
      {
        title: "TransMilenio Calle 85",
        description: "A 4 min a pie por la carrera 12",
      },
      {
        title: "Acceso adaptado",
        description: "Entrada a pie de calle",
      },
      {
        title: "Mejor con cita previa",
        description: "Llámanos antes de venir",
      },
    ],
  },
  {
    name: "Centro Veterinario San Rafael",
    businessName: "San Rafael Veterinaria",
    description:
      "Consultas y vacunación con un equipo que acompaña a la mascota en cada etapa de su vida.",
    address: "Calle 30 #43-25",
    city: "Medellín",
    imageUrl: "/images/provider.png",
    rating: 4.7,
    reviewCount: 96,
    verified: true,
    stats: [
      { value: "8+", label: "años de experiencia" },
      { value: "2.100+", label: "mascotas atendidas" },
      { value: "96 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 3 h",
    openingHours: [
      { days: "Lunes a viernes", hours: "09:00–18:00" },
      { days: "Sábados", hours: "09:00–13:00" },
      { days: "Domingos", hours: "Cerrado" },
    ],
    openingHoursNote:
      "Los sábados atendemos solo con cita previa.",
    phone: "+57 604 512 9080",
    email: "contacto@sanrafael.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/sanrafael.demo" },
      { label: "Facebook", href: "https://facebook.com/sanrafael.demo" },
    ],
    visitInfo: [
      {
        title: "Metro El Poblado",
        description: "Línea A · A 8 min a pie",
      },
      {
        title: "Parqueadero",
        description: "Cupos para clientes",
      },
      {
        title: "Mejor con cita previa",
        description: "Agenda por teléfono",
      },
    ],
  },
  {
    name: "Hospital Veterinario del Norte",
    businessName: "Hospital del Norte",
    description:
      "Diagnóstico por imagen y medicina preventiva para casos que necesitan seguimiento.",
    address: "Calle 116 #21-08",
    city: "Bogotá",
    imageUrl: "/images/provider.png",
    rating: 4.8,
    reviewCount: 210,
    verified: true,
    stats: [
      { value: "15+", label: "años de experiencia" },
      { value: "6.800+", label: "mascotas atendidas" },
      { value: "97 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: false,
    responseTime: "Urgencias: responde en menos de 1 h",
    openingHours: [
      { days: "Lunes a domingo", hours: "24 horas" },
      { days: "Urgencias", hours: "24 horas" },
      { days: "Consulta general", hours: "08:00–18:00" },
    ],
    openingHoursNote:
      "Las consultas generales se agendan de lunes a sábado.",
    phone: "+57 601 658 4421",
    email: "urgencias@hospitalnorte.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/hospitalnorte.demo" },
      { label: "LinkedIn", href: "https://linkedin.com/company/hospitalnorte-demo" },
    ],
    visitInfo: [
      {
        title: "Autopista Norte",
        description: "Salida 116 · A 3 min en carro",
      },
      {
        title: "Urgencias 24 h",
        description: "Ingreso por la puerta lateral",
      },
      {
        title: "Parqueadero",
        description: "Cupos disponibles",
      },
    ],
  },
  {
    name: "Happy Paws Grooming",
    businessName: "Happy Paws",
    description:
      "Peluquería con baño y corte adaptados a la raza, el pelaje y la piel de cada mascota.",
    address: "Calle 85 #12-34",
    city: "Bogotá",
    imageUrl: "/images/shower.png",
    rating: 4.8,
    reviewCount: 143,
    verified: true,
    stats: [
      { value: "6+", label: "años de experiencia" },
      { value: "1.900+", label: "mascotas atendidas" },
      { value: "99 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 1 h",
    openingHours: [
      { days: "Lunes a sábado", hours: "10:00–19:00" },
      { days: "Domingos", hours: "Cerrado" },
      { days: "Spa completo", hours: "Con reserva" },
    ],
    openingHoursNote:
      "Reserva con 24 h de anticipación para el servicio de spa.",
    phone: "+57 601 795 2240",
    email: "hola@happypaws.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/happypaws.demo" },
      { label: "Facebook", href: "https://facebook.com/happypaws.demo" },
    ],
    visitInfo: [
      {
        title: "TransMilenio Calle 85",
        description: "A 5 min a pie por la carrera 12",
      },
      {
        title: "Zona de espera",
        description: "Espacio para tutores",
      },
      {
        title: "Cita previa",
        description: "Evita filas los sábados",
      },
    ],
  },
  {
    name: "Peluquería Patitas Felices",
    businessName: "Patitas Felices",
    description:
      "Estética canina y felina con productos suaves y trato tranquilo.",
    address: "Calle 9 #46-30",
    city: "Cali",
    imageUrl: "/images/shower.png",
    rating: 4.4,
    reviewCount: 67,
    verified: false,
    stats: [
      { value: "4+", label: "años de experiencia" },
      { value: "800+", label: "mascotas atendidas" },
      { value: "94 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 4 h",
    openingHours: [
      { days: "Lunes a viernes", hours: "09:00–18:30" },
      { days: "Sábados", hours: "09:00–15:00" },
      { days: "Domingos", hours: "Cerrado" },
    ],
    openingHoursNote:
      "Atendemos mascotas de todas las edades con paciencia.",
    phone: "+57 602 486 7710",
    email: "contacto@patitasfelices.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/patitasfelices.demo" },
    ],
    visitInfo: [
      {
        title: "Estación Unidad Deportiva",
        description: "A 10 min a pie",
      },
      {
        title: "Acceso adaptado",
        description: "Rampa en la entrada",
      },
      {
        title: "Cita previa",
        description: "Recomendada para razas grandes",
      },
    ],
  },
  {
    name: "Paseo diario con Milo",
    businessName: "Paseos con Milo",
    description:
      "Paseos supervisados con reporte del recorrido y atención a las rutinas de la mascota.",
    address: "Calle 72 #10-34",
    city: "Bogotá",
    imageUrl: "/images/paseo.png",
    rating: 4.9,
    reviewCount: 156,
    verified: true,
    stats: [
      { value: "5+", label: "años de experiencia" },
      { value: "1.400+", label: "mascotas atendidas" },
      { value: "98 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 2 h",
    openingHours: [
      { days: "Lunes a viernes", hours: "06:00–20:00" },
      { days: "Sábados", hours: "07:00–18:00" },
      { days: "Domingos", hours: "08:00–16:00" },
    ],
    openingHoursNote:
      "Los paseos se confirman el día anterior.",
    phone: "+57 601 315 6629",
    email: "hola@paseosconmilo.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/paseosconmilo.demo" },
      { label: "Facebook", href: "https://facebook.com/paseosconmilo.demo" },
    ],
  },
  {
    name: "Adiestramiento Canino Pro",
    businessName: "Canino Pro",
    description:
      "Entrenamiento con refuerzo positivo para la convivencia diaria en casa.",
    address: "Calle 85 #12-34",
    city: "Bogotá",
    imageUrl: "/images/service-1.png",
    rating: 4.8,
    reviewCount: 92,
    verified: true,
    stats: [
      { value: "9+", label: "años de experiencia" },
      { value: "950+", label: "mascotas atendidas" },
      { value: "97 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 5 h",
    openingHours: [
      { days: "Lunes a viernes", hours: "08:00–18:00" },
      { days: "Sábados", hours: "08:00–12:00" },
      { days: "Domingos", hours: "Cerrado" },
    ],
    openingHoursNote:
      "Las sesiones se agendan en bloques de 45 a 60 min.",
    phone: "+57 601 527 9044",
    email: "info@caninopro.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/caninopro.demo" },
      { label: "Facebook", href: "https://facebook.com/caninopro.demo" },
    ],
    visitInfo: [
      {
        title: "Calle 85",
        description: "A 6 min del centro comercial",
      },
      {
        title: "Zona de entrenamiento",
        description: "Patio cubierto",
      },
      {
        title: "Cita previa",
        description: "Primera sesión de evaluación",
      },
    ],
  },
  {
    name: "Guardería Huellitas",
    businessName: "Huellitas",
    description:
      "Guardería diurna con juego, descanso y alimentación en un espacio seguro.",
    address: "Carrera 7 #71-21",
    city: "Bogotá",
    imageUrl: "/images/service-2.png",
    rating: 4.8,
    reviewCount: 134,
    verified: true,
    stats: [
      { value: "7+", label: "años de experiencia" },
      { value: "2.300+", label: "mascotas atendidas" },
      { value: "99 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 1 h",
    openingHours: [
      { days: "Lunes a sábado", hours: "07:00–19:00" },
      { days: "Domingos", hours: "08:00–16:00" },
      { days: "Estancia nocturna", hours: "Con reserva" },
    ],
    openingHoursNote:
      "La guardería cierra a las 19:00; después hay recargo por espera.",
    phone: "+57 601 236 8890",
    email: "hola@huellitas.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/huellitas.demo" },
      { label: "Facebook", href: "https://facebook.com/huellitas.demo" },
    ],
    visitInfo: [
      {
        title: "Carrera 7 #71-21",
        description: "Ingreso por el costado norte",
      },
      {
        title: "Zona verde",
        description: "Patio de juego techado",
      },
      {
        title: "Cita previa",
        description: "Visita guiada antes de la primera estancia",
      },
    ],
  },
  {
    name: "Pet Sitter de Confianza",
    businessName: "Confianza Pet Sitting",
    description:
      "Cuidado en el domicilio del propietario para mantener las rutinas de la mascota.",
    address: "Carrera 43A #1-50",
    city: "Medellín",
    imageUrl: "/images/service-3.png",
    rating: 4.9,
    reviewCount: 187,
    verified: true,
    stats: [
      { value: "6+", label: "años de experiencia" },
      { value: "1.100+", label: "mascotas atendidas" },
      { value: "99 %", label: "familias satisfechas" },
    ],
    acceptingNewAppointments: true,
    responseTime: "Habitualmente responde en menos de 2 h",
    openingHours: [
      { days: "Lunes a domingo", hours: "07:00–20:00" },
      { days: "Visitas", hours: "Una o dos al día" },
      { days: "Festivos", hours: "Con reserva" },
    ],
    openingHoursNote:
      "Las visitas se coordinan con 48 h de anticipación.",
    phone: "+57 604 322 5561",
    email: "hola@petcareconfianza.demo",
    socials: [
      { label: "Instagram", href: "https://instagram.com/confianzapetsitting.demo" },
      { label: "LinkedIn", href: "https://linkedin.com/company/confianza-petsitting-demo" },
    ],
    visitInfo: [
      {
        title: "Cobertura",
        description: "Medellín y área metropolitana",
      },
      {
        title: "Visitas",
        description: "Una o dos veces al día",
      },
      {
        title: "Reporte",
        description: "Fotos y notas después de cada visita",
      },
    ],
  },
];

/**
 * Relaciones iniciales del catálogo: “este proveedor ofrece este servicio”.
 * La misma instancia de `Service` aparece en varios proveedores y no se duplica
 * información del servicio dentro de `ProviderService`.
 */
const PROVIDER_SERVICES_SEED: readonly {
  provider: string;
  service: string;
}[] = [
  { provider: "Clínica Veterinaria Oliva", service: "Consulta veterinaria integral" },
  { provider: "Clínica Veterinaria Oliva", service: "Vacunación y prevención" },
  { provider: "Clínica Veterinaria Oliva", service: "Ecografía y diagnóstico" },
  { provider: "Clínica Veterinaria Oliva", service: "Desparasitación interna" },
  { provider: "Centro Veterinario San Rafael", service: "Consulta veterinaria integral" },
  { provider: "Centro Veterinario San Rafael", service: "Vacunación y prevención" },
  { provider: "Hospital Veterinario del Norte", service: "Consulta veterinaria integral" },
  { provider: "Hospital Veterinario del Norte", service: "Ecografía y diagnóstico" },
  { provider: "Hospital Veterinario del Norte", service: "Desparasitación interna" },
  { provider: "Happy Paws Grooming", service: "Baño y corte completo" },
  { provider: "Happy Paws Grooming", service: "Baño medicado" },
  { provider: "Peluquería Patitas Felices", service: "Baño y corte completo" },
  { provider: "Peluquería Patitas Felices", service: "Spa completo para mascotas" },
  { provider: "Paseo diario con Milo", service: "Paseo diario de 60 minutos" },
  { provider: "Paseo diario con Milo", service: "Paseo corto de 30 minutos" },
  { provider: "Adiestramiento Canino Pro", service: "Adiestramiento canino básico" },
  { provider: "Adiestramiento Canino Pro", service: "Educación positiva" },
  { provider: "Guardería Huellitas", service: "Guardería por día" },
  {
    provider: "Guardería Huellitas",
    service: "Cuidado en casa del pet sitter",
  },
  {
    provider: "Pet Sitter de Confianza",
    service: "Cuidado en casa del pet sitter",
  },
];

type SeedStats = {
  created: number;
  updated: number;
  unchanged: number;
};

/**
 * Igualdad por valor. Los campos nuevos (`stats`, `openingHours`, `socials`,
 * `visitInfo`) son arrays de objetos: compararlos por referencia haría que el
 * seed los reescribiera en cada ejecución y rompería la idempotencia.
 */
function isSameValue(current: unknown, desired: unknown): boolean {
  if (current === desired) return true;

  if (
    typeof current === "object" &&
    current !== null &&
    typeof desired === "object" &&
    desired !== null
  ) {
    return JSON.stringify(current) === JSON.stringify(desired);
  }

  return false;
}

/** Campos del seed que difieren del documento actual. */
function changedFields<T extends object>(
  current: T,
  desired: Partial<T>
): Partial<T> {
  const changes: Partial<T> = {};

  for (const key of Object.keys(desired) as (keyof T)[]) {
    const value = desired[key];
    if (value !== undefined && !isSameValue(current[key], value)) {
      changes[key] = value;
    }
  }

  return changes;
}

/** Crea o actualiza los servicios por su clave natural `name`. */
async function seedServices(
  now: Date
): Promise<{ ids: Map<string, ObjectId>; stats: SeedStats }> {
  const db = await getDatabase();
  const services = db.collection<ServiceDocument>(SERVICES_COLLECTION);
  const existing = await services
    .find({ name: { $in: SERVICES_SEED.map((service) => service.name) } })
    .toArray();
  const byName = new Map(existing.map((service) => [service.name, service]));

  const ids = new Map<string, ObjectId>();
  const stats: SeedStats = { created: 0, updated: 0, unchanged: 0 };

  for (const seed of SERVICES_SEED) {
    const current = byName.get(seed.name);

    if (!current) {
      const service: ServiceDocument = {
        ...seed,
        _id: new ObjectId(),
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      await services.insertOne(service);
      ids.set(seed.name, service._id);
      stats.created += 1;
      continue;
    }

    ids.set(seed.name, current._id);
    const changes = changedFields(current, { ...seed, active: true });

    if (Object.keys(changes).length === 0) {
      stats.unchanged += 1;
      continue;
    }

    await services.updateOne(
      { _id: current._id },
      { $set: { ...changes, updatedAt: now } }
    );
    stats.updated += 1;
  }

  return { ids, stats };
}

/** Crea o actualiza los proveedores por su clave natural `name`. */
async function seedProviders(
  now: Date
): Promise<{ ids: Map<string, ObjectId>; stats: SeedStats }> {
  const db = await getDatabase();
  const providers = db.collection<ProviderDocument>(PROVIDERS_COLLECTION);
  const existing = await providers
    .find({ name: { $in: PROVIDERS_SEED.map((provider) => provider.name) } })
    .toArray();
  const byName = new Map(existing.map((provider) => [provider.name, provider]));

  const ids = new Map<string, ObjectId>();
  const stats: SeedStats = { created: 0, updated: 0, unchanged: 0 };

  for (const seed of PROVIDERS_SEED) {
    const current = byName.get(seed.name);

    if (!current) {
      const provider: ProviderDocument = {
        ...seed,
        _id: new ObjectId(),
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      await providers.insertOne(provider);
      ids.set(seed.name, provider._id);
      stats.created += 1;
      continue;
    }

    ids.set(seed.name, current._id);
    const changes = changedFields(current, { ...seed, active: true });

    if (Object.keys(changes).length === 0) {
      stats.unchanged += 1;
      continue;
    }

    await providers.updateOne(
      { _id: current._id },
      { $set: { ...changes, updatedAt: now } }
    );
    stats.updated += 1;
  }

  return { ids, stats };
}

/** Clave de una relación dentro de una ejecución del seed. */
function relationKey(providerId: ObjectId, serviceId: ObjectId): string {
  return `${providerId.toHexString()}:${serviceId.toHexString()}`;
}

/**
 * Crea o actualiza las relaciones `providerServices` por la combinación única
 * `providerId + serviceId`. No escribe el índice único (ver “Índices” abajo),
 * así que el filtro de la consulta es la garantía de no duplicar.
 */
async function seedProviderServices(
  serviceIds: Map<string, ObjectId>,
  providerIds: Map<string, ObjectId>,
  now: Date
): Promise<SeedStats> {
  const db = await getDatabase();
  const providerServices =
    db.collection<ProviderServiceDocument>(PROVIDER_SERVICES_COLLECTION);

  const pairs = PROVIDER_SERVICES_SEED.map(({ provider, service }) => {
    const providerId = providerIds.get(provider);
    const serviceId = serviceIds.get(service);

    if (!providerId || !serviceId) {
      throw new Error(
        `Relación de seed sin referencia: ${provider} → ${service}`
      );
    }

    return { providerId, serviceId };
  });

  const existing = await providerServices
    .find({ providerId: { $in: [...new Set(pairs.map((pair) => pair.providerId))] } })
    .toArray();
  const byPair = new Map(
    existing.map((relation) => [
      relationKey(relation.providerId, relation.serviceId),
      relation,
    ])
  );

  const stats: SeedStats = { created: 0, updated: 0, unchanged: 0 };

  for (const { providerId, serviceId } of pairs) {
    const current = byPair.get(relationKey(providerId, serviceId));

    if (!current) {
      const relation: ProviderServiceDocument = {
        _id: new ObjectId(),
        providerId,
        serviceId,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      await providerServices.insertOne(relation);
      stats.created += 1;
      continue;
    }

    if (current.active) {
      stats.unchanged += 1;
      continue;
    }

    await providerServices.updateOne(
      { _id: current._id },
      { $set: { active: true, updatedAt: now } }
    );
    stats.updated += 1;
  }

  return stats;
}

/** `3 creados, 0 actualizados, 1 sin cambios`. */
function formatStats({ created, updated, unchanged }: SeedStats): string {
  return `${created} creados, ${updated} actualizados, ${unchanged} sin cambios`;
}

async function main(): Promise<void> {
  const now = new Date();

  const services = await seedServices(now);
  const providers = await seedProviders(now);
  const providerServices = await seedProviderServices(
    services.ids,
    providers.ids,
    now
  );

  console.log("Seed del catálogo completado:");
  console.log(`  services: ${formatStats(services.stats)}`);
  console.log(`  providers: ${formatStats(providers.stats)}`);
  console.log(`  providerServices: ${formatStats(providerServices)}`);
}

main()
  .then(closeMongoConnection)
  .catch(async (error: unknown) => {
    console.error("El seed falló:", error);
    process.exitCode = 1;
    await closeMongoConnection();
  });
