import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/current-user";
import type { PublicUser } from "@/lib/auth/public-user";

import { requireSurgeryOwner, requireSurgeryProvider } from "./session";

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(),
}));

const requireUserMock = vi.mocked(requireUser);
const OWNER_ID = "507f1f77bcf86cd799439011";
const PROVIDER_USER_ID = "507f191e810c19729de860ea";
const PROVIDER_ID = "507f1f77bcf86cd799439012";

function ownerUser(): PublicUser {
  return {
    id: OWNER_ID,
    name: "Dueña",
    email: "owner@example.test",
    role: "owner",
  };
}

function providerUser(providerId?: string): PublicUser {
  return {
    id: PROVIDER_USER_ID,
    name: "Veterinaria",
    email: "provider@example.test",
    role: "provider",
    ...(providerId ? { providerId } : {}),
  };
}

describe("cirugía session permissions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("resolves the owner ID only for an owner session", async () => {
    requireUserMock.mockResolvedValue({ user: ownerUser() });

    const result = await requireSurgeryOwner();

    expect("response" in result).toBe(false);
    if (!("response" in result)) {
      expect(result.userId.toHexString()).toBe(OWNER_ID);
    }
  });

  it("denies provider sessions from owner-only operations", async () => {
    requireUserMock.mockResolvedValue({
      user: providerUser(PROVIDER_ID),
    });

    const result = await requireSurgeryOwner();

    expect("response" in result).toBe(true);
    if ("response" in result) expect(result.response.status).toBe(403);
  });

  it("resolves provider scope and rejects provider accounts without a link", async () => {
    requireUserMock.mockResolvedValue({
      user: providerUser(PROVIDER_ID),
    });
    const linked = await requireSurgeryProvider();

    expect("response" in linked).toBe(false);
    if (!("response" in linked)) {
      expect(linked.providerId.toHexString()).toBe(PROVIDER_ID);
    }

    requireUserMock.mockResolvedValue({ user: providerUser() });
    const unlinked = await requireSurgeryProvider();

    expect("response" in unlinked).toBe(true);
    if ("response" in unlinked) expect(unlinked.response.status).toBe(403);
  });

  it("does not bypass authentication when no session exists", async () => {
    const unauthorized = NextResponse.json({ error: "No autenticado." }, {
      status: 401,
    });
    requireUserMock.mockResolvedValue({ response: unauthorized });

    const result = await requireSurgeryProvider();

    expect("response" in result).toBe(true);
    if ("response" in result) expect(result.response).toBe(unauthorized);
  });
});
