import { MongoServerError, ObjectId } from "mongodb";

import {
  PROVIDERS_COLLECTION,
  SURGERY_AVAILABILITY_COLLECTION,
  SURGERY_OFFERINGS_COLLECTION,
  SURGERY_REQUESTS_COLLECTION,
  type ProviderDocument,
  type SurgeryAvailabilitySlotDocument,
  type SurgeryOfferingDocument,
  type SurgeryRequestDocument,
  type SurgeryRequestStatus,
} from "@/lib/models";

import { findPetByIdForOwner } from "./pets";
import { getDatabase } from "./database";

export type SurgeryOfferingWithAvailability = {
  offering: SurgeryOfferingDocument;
  provider: ProviderDocument;
  slots: SurgeryAvailabilitySlotDocument[];
};

export type CreateSurgeryRequestResult =
  | { ok: true; request: SurgeryRequestDocument }
  | {
      ok: false;
      reason: "pet_not_found" | "offering_unavailable" | "slot_unavailable";
    };

export type SurgeryRequestUpdateResult =
  | { ok: true; request: SurgeryRequestDocument }
  | {
      ok: false;
      reason: "not_found" | "invalid_state" | "slot_unavailable" | "stale";
    };

let indexesReady: Promise<void> | undefined;

async function ensureSurgeryIndexes(): Promise<void> {
  if (!indexesReady) {
    indexesReady = (async () => {
      const db = await getDatabase();
      await Promise.all([
        db
          .collection<SurgeryAvailabilitySlotDocument>(
            SURGERY_AVAILABILITY_COLLECTION
          )
          .createIndex({ providerId: 1, startsAt: 1 }, { unique: true }),
        db
          .collection<SurgeryAvailabilitySlotDocument>(
            SURGERY_AVAILABILITY_COLLECTION
          )
          .createIndex({ offeringId: 1, active: 1, startsAt: 1 }),
        db
          .collection<SurgeryRequestDocument>(SURGERY_REQUESTS_COLLECTION)
          .createIndex({ userId: 1, createdAt: -1 }),
        db
          .collection<SurgeryRequestDocument>(SURGERY_REQUESTS_COLLECTION)
          .createIndex({ providerId: 1, status: 1, createdAt: -1 }),
        db
          .collection<SurgeryOfferingDocument>(SURGERY_OFFERINGS_COLLECTION)
          .createIndex({ providerId: 1, active: 1 }),
      ]);
    })().catch((error: unknown) => {
      indexesReady = undefined;
      throw error;
    });
  }

  await indexesReady;
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11000;
}

async function getCollections() {
  const db = await getDatabase();
  return {
    offerings: db.collection<SurgeryOfferingDocument>(
      SURGERY_OFFERINGS_COLLECTION
    ),
    slots: db.collection<SurgeryAvailabilitySlotDocument>(
      SURGERY_AVAILABILITY_COLLECTION
    ),
    requests: db.collection<SurgeryRequestDocument>(
      SURGERY_REQUESTS_COLLECTION
    ),
    providers: db.collection<ProviderDocument>(PROVIDERS_COLLECTION),
  };
}

export async function findActiveSurgeryOfferings(
  onlyProviderId?: ObjectId
): Promise<SurgeryOfferingWithAvailability[]> {
  const { offerings, slots, providers } = await getCollections();
  const filter = onlyProviderId
    ? { providerId: onlyProviderId, active: true }
    : { active: true };
  const activeOfferings = await offerings
    .find(filter)
    .sort({ procedureName: 1 })
    .toArray();

  if (activeOfferings.length === 0) return [];

  const providerIds = [
    ...new Map(
      activeOfferings.map((item) => [item.providerId.toHexString(), item.providerId])
    ).values(),
  ];
  const activeProviders = await providers
    .find({ _id: { $in: providerIds }, active: true })
    .toArray();
  const providersById = new Map(
    activeProviders.map((provider) => [provider._id.toHexString(), provider])
  );
  const offeringIds = activeOfferings.map((item) => item._id);
  const now = new Date();
  const availableSlots = await slots
    .find({
      offeringId: { $in: offeringIds },
      active: true,
      startsAt: { $gt: now },
      requestId: { $exists: false },
    })
    .sort({ startsAt: 1 })
    .toArray();
  const slotsByOffering = new Map<string, SurgeryAvailabilitySlotDocument[]>();

  for (const slot of availableSlots) {
    const key = slot.offeringId.toHexString();
    const existing = slotsByOffering.get(key);
    if (existing) existing.push(slot);
    else slotsByOffering.set(key, [slot]);
  }

  return activeOfferings.flatMap((offering) => {
    const provider = providersById.get(offering.providerId.toHexString());
    if (!provider) return [];

    return [
      {
        offering,
        provider,
        slots: slotsByOffering.get(offering._id.toHexString()) ?? [],
      },
    ];
  });
}

export async function createSurgeryOfferingForProvider(
  providerId: ObjectId,
  data: Pick<
    SurgeryOfferingDocument,
    "procedureName" | "description" | "estimatedPrice"
  >
): Promise<SurgeryOfferingDocument | null> {
  await ensureSurgeryIndexes();
  const { offerings, providers } = await getCollections();
  const provider = await providers.findOne(
    { _id: providerId, active: true },
    { projection: { _id: 1 } }
  );

  if (!provider) return null;

  const now = new Date();
  const offering: SurgeryOfferingDocument = {
    ...data,
    _id: new ObjectId(),
    providerId,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  await offerings.insertOne(offering);
  return offering;
}

export async function createSurgerySlotForProvider(
  providerId: ObjectId,
  offeringId: ObjectId,
  startsAt: Date
): Promise<
  | { ok: true; slot: SurgeryAvailabilitySlotDocument }
  | { ok: false; reason: "offering_unavailable" | "invalid_time" | "duplicate" }
> {
  await ensureSurgeryIndexes();
  const { offerings, slots } = await getCollections();

  const offering = await offerings.findOne({
    _id: offeringId,
    providerId,
    active: true,
  });

  if (!offering) return { ok: false, reason: "offering_unavailable" };
  if (startsAt.getTime() <= Date.now()) {
    return { ok: false, reason: "invalid_time" };
  }

  const now = new Date();
  const slot: SurgeryAvailabilitySlotDocument = {
    _id: new ObjectId(),
    providerId,
    offeringId,
    startsAt,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await slots.insertOne(slot);
    return { ok: true, slot };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { ok: false, reason: "duplicate" };
    }

    throw error;
  }
}

export async function createSurgeryRequestForOwner(input: {
  userId: ObjectId;
  petId: ObjectId;
  offeringId: ObjectId;
  slotId: ObjectId;
  notes?: string;
}): Promise<CreateSurgeryRequestResult> {
  await ensureSurgeryIndexes();
  const { offerings, slots, requests, providers } = await getCollections();
  const pet = await findPetByIdForOwner(input.userId, input.petId);
  if (!pet) return { ok: false, reason: "pet_not_found" };

  const offering = await offerings.findOne({
    _id: input.offeringId,
    active: true,
  });
  if (!offering) return { ok: false, reason: "offering_unavailable" };

  const provider = await providers.findOne({
    _id: offering.providerId,
    active: true,
  });
  if (!provider) return { ok: false, reason: "offering_unavailable" };

  const now = new Date();
  const slot = await slots.findOne({
    _id: input.slotId,
    offeringId: offering._id,
    providerId: offering.providerId,
    active: true,
    startsAt: { $gt: now },
    requestId: { $exists: false },
  });
  if (!slot) return { ok: false, reason: "slot_unavailable" };

  const requestId = new ObjectId();
  const claim = await slots.updateOne(
    {
      _id: slot._id,
      active: true,
      startsAt: { $gt: now },
      requestId: { $exists: false },
    },
    { $set: { requestId, updatedAt: now } }
  );
  if (claim.modifiedCount !== 1) {
    return { ok: false, reason: "slot_unavailable" };
  }

  const request: SurgeryRequestDocument = {
    _id: requestId,
    userId: input.userId,
    petId: pet._id,
    offeringId: offering._id,
    providerId: provider._id,
    slotId: slot._id,
    scheduledAt: slot.startsAt,
    status: "pending_review",
    petName: pet.name,
    procedureName: offering.procedureName,
    providerName: provider.businessName ?? provider.name,
    ...(input.notes ? { notes: input.notes } : {}),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await requests.insertOne(request);
    return { ok: true, request };
  } catch (error) {
    try {
      await slots.updateOne(
        { _id: slot._id, requestId },
        { $unset: { requestId: "" }, $set: { updatedAt: new Date() } }
      );
    } catch (releaseError) {
      console.error("Could not release surgery slot after failed request", releaseError);
    }

    throw error;
  }
}

export async function findSurgeryRequestsByOwner(
  userId: ObjectId
): Promise<SurgeryRequestDocument[]> {
  const { requests } = await getCollections();
  return requests.find({ userId }).sort({ createdAt: -1 }).toArray();
}

export async function findSurgeryRequestsByProvider(
  providerId: ObjectId
): Promise<SurgeryRequestDocument[]> {
  const { requests } = await getCollections();
  return requests.find({ providerId }).sort({ createdAt: -1 }).toArray();
}

export async function findSurgeryRequestByOwner(
  userId: ObjectId,
  id: ObjectId
): Promise<SurgeryRequestDocument | null> {
  const { requests } = await getCollections();
  return requests.findOne({ _id: id, userId });
}

export async function findSurgeryRequestByProvider(
  providerId: ObjectId,
  id: ObjectId
): Promise<SurgeryRequestDocument | null> {
  const { requests } = await getCollections();
  return requests.findOne({ _id: id, providerId });
}

async function releaseSlot(
  slotId: ObjectId,
  requestId: ObjectId
): Promise<void> {
  const { slots } = await getCollections();
  await slots.updateOne(
    { _id: slotId, requestId },
    { $unset: { requestId: "" }, $set: { updatedAt: new Date() } }
  );
}

export async function cancelSurgeryRequestForOwner(
  userId: ObjectId,
  id: ObjectId
): Promise<SurgeryRequestUpdateResult> {
  const { requests } = await getCollections();
  const current = await requests.findOne({ _id: id, userId });
  if (!current) return { ok: false, reason: "not_found" };
  if (
    current.status === "completed" ||
    current.status === "cancelled"
  ) {
    return { ok: false, reason: "invalid_state" };
  }

  const updated = await requests.findOneAndUpdate(
    { _id: id, userId, status: current.status },
    { $set: { status: "cancelled", updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) return { ok: false, reason: "stale" };
  await releaseSlot(current.slotId, id);
  return { ok: true, request: updated };
}

export async function updateSurgeryRequestForProvider(input: {
  providerId: ObjectId;
  id: ObjectId;
  status: SurgeryRequestStatus;
  slotId?: ObjectId;
}): Promise<SurgeryRequestUpdateResult> {
  const { requests, slots } = await getCollections();
  const current = await requests.findOne({
    _id: input.id,
    providerId: input.providerId,
  });
  if (!current) return { ok: false, reason: "not_found" };

  const nextSlotId = input.slotId;
  if (
    nextSlotId &&
    nextSlotId.toHexString() !== current.slotId.toHexString()
  ) {
    const now = new Date();
    const nextSlot = await slots.findOne({
      _id: nextSlotId,
      providerId: input.providerId,
      offeringId: current.offeringId,
      active: true,
      startsAt: { $gt: now },
      requestId: { $exists: false },
    });
    if (!nextSlot) return { ok: false, reason: "slot_unavailable" };

    const claim = await slots.updateOne(
      {
        _id: nextSlot._id,
        active: true,
        startsAt: { $gt: now },
        requestId: { $exists: false },
      },
      { $set: { requestId: current._id, updatedAt: now } }
    );
    if (claim.modifiedCount !== 1) {
      return { ok: false, reason: "slot_unavailable" };
    }

    const updated = await requests.findOneAndUpdate(
      {
        _id: current._id,
        providerId: input.providerId,
        status: current.status,
        slotId: current.slotId,
      },
      {
        $set: {
          status: input.status,
          slotId: nextSlot._id,
          scheduledAt: nextSlot.startsAt,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      await releaseSlot(nextSlot._id, current._id);
      return { ok: false, reason: "stale" };
    }

    await releaseSlot(current.slotId, current._id);
    return { ok: true, request: updated };
  }

  if (input.status === current.status) {
    return { ok: true, request: current };
  }

  const updated = await requests.findOneAndUpdate(
    {
      _id: current._id,
      providerId: input.providerId,
      status: current.status,
      slotId: current.slotId,
    },
    { $set: { status: input.status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) return { ok: false, reason: "stale" };

  if (input.status === "cancelled") {
    await releaseSlot(current.slotId, current._id);
  }

  return { ok: true, request: updated };
}
