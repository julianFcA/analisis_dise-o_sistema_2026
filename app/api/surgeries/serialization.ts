import type {
  SurgeryAvailabilitySlotDocument,
  SurgeryRequestDocument,
} from "@/lib/models";
import type { SurgeryOfferingWithAvailability } from "@/lib/repositories/surgeries";

export function toSurgeryOfferingResponse(
  item: SurgeryOfferingWithAvailability
) {
  return {
    id: item.offering._id.toHexString(),
    procedureName: item.offering.procedureName,
    description: item.offering.description,
    ...(item.offering.estimatedPrice !== undefined
      ? { estimatedPrice: item.offering.estimatedPrice }
      : {}),
    provider: {
      id: item.provider._id.toHexString(),
      name: item.provider.businessName ?? item.provider.name,
      city: item.provider.city,
      address: item.provider.address,
      imageUrl: item.provider.imageUrl,
    },
    availableSlots: item.slots.map(toSurgerySlotResponse),
  };
}

export function toSurgerySlotResponse(slot: SurgeryAvailabilitySlotDocument) {
  return {
    id: slot._id.toHexString(),
    startsAt: slot.startsAt.toISOString(),
  };
}

export function toSurgeryRequestResponse(request: SurgeryRequestDocument) {
  return {
    id: request._id.toHexString(),
    petId: request.petId.toHexString(),
    petName: request.petName,
    offeringId: request.offeringId.toHexString(),
    procedureName: request.procedureName,
    providerId: request.providerId.toHexString(),
    providerName: request.providerName,
    slotId: request.slotId.toHexString(),
    scheduledAt: request.scheduledAt.toISOString(),
    status: request.status,
    ...(request.notes !== undefined ? { notes: request.notes } : {}),
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}
