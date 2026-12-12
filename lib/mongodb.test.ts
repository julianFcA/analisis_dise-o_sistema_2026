import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { connectMock, constructorMock } = vi.hoisted(() => ({
  connectMock: vi.fn(),
  constructorMock: vi.fn(),
}));

vi.mock("mongodb", () => ({
  MongoClient: class {
    constructor(uri: string) {
      constructorMock(uri);
    }

    connect = connectMock;
  },
}));

describe("MongoDB client initialization", () => {
  beforeEach(() => {
    connectMock.mockReset();
    constructorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("allows module import without MONGODB_URI and fails only when connecting", async () => {
    vi.stubEnv("MONGODB_URI", "");

    const { default: getMongoClient } = await import("./mongodb");

    expect(() => getMongoClient()).toThrow("MONGODB_URI no está definida");
    expect(constructorMock).not.toHaveBeenCalled();
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("connects on first use and reuses the pending connection", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    const connectedClient = {};
    connectMock.mockResolvedValue(connectedClient);

    const { default: getMongoClient } = await import("./mongodb");
    const firstConnection = getMongoClient();
    const secondConnection = getMongoClient();

    expect(constructorMock).toHaveBeenCalledWith("mongodb://localhost/test");
    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(secondConnection).toBe(firstConnection);
    await expect(firstConnection).resolves.toBe(connectedClient);
  });

  it("allows retry after a connection failure", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    const connectionError = new Error("Connection failed");
    const connectedClient = {};
    connectMock
      .mockRejectedValueOnce(connectionError)
      .mockResolvedValueOnce(connectedClient);

    const { default: getMongoClient } = await import("./mongodb");

    await expect(getMongoClient()).rejects.toBe(connectionError);
    await expect(getMongoClient()).resolves.toBe(connectedClient);
    expect(constructorMock).toHaveBeenCalledTimes(2);
    expect(connectMock).toHaveBeenCalledTimes(2);
  });
});
