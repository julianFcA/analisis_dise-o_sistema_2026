import type { Metadata } from "next";

import SurgeryProgram from "@/components/surgeries/SurgeryProgram";

export const metadata: Metadata = {
  title: "Cirugías Programadas · PetCare",
  description:
    "Consulta procedimientos veterinarios y solicita un horario sujeto a revisión del proveedor.",
};

export default function ScheduledSurgeriesPage() {
  return <SurgeryProgram />;
}
