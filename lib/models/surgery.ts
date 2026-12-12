import type { ObjectId } from "mongodb";

export const SURGERY_OFFERINGS_COLLECTION = "surgeryOfferings";
export const SURGERY_AVAILABILITY_COLLECTION = "surgeryAvailability";
export const SURGERY_REQUESTS_COLLECTION = "surgeryRequests";

export const SURGERY_REQUEST_STATUSES = [
  "pending_review",
  "veterinary_assessment_pending",
  "confirmed",
  "rescheduled",
  "completed",
  "cancelled",
] as const;

export type SurgeryRequestStatus =
  (typeof SURGERY_REQUEST_STATUSES)[number];

export type SurgeryOfferingDocument = {
  _id: ObjectId;
  providerId: ObjectId;
  procedureName: string;
  description: string;
  estimatedPrice?: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type SurgeryAvailabilitySlotDocument = {
  _id: ObjectId;
  providerId: ObjectId;
  offeringId: ObjectId;
  startsAt: Date;
  active: boolean;
  /** Presente mientras una solicitud ocupa este horario. */
  requestId?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type SurgeryRequestDocument = {
  _id: ObjectId;
  userId: ObjectId;
  petId: ObjectId;
  offeringId: ObjectId;
  providerId: ObjectId;
  slotId: ObjectId;
  scheduledAt: Date;
  status: SurgeryRequestStatus;
  /** Datos de presentación para conservar un historial legible. */
  petName: string;
  procedureName: string;
  providerName: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
};
