import { MongoClient } from "mongodb";

let client: MongoClient | undefined;
let clientPromise: Promise<MongoClient> | undefined;

/**
 * Conectar solo cuando una operación usa MongoDB. Esto permite importar los
 * Route Handlers durante `next build` sin necesitar secretos de runtime.
 */
export default function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI no está definida");
  }

  if (!clientPromise) {
    client = new MongoClient(uri);
    clientPromise = client.connect().catch((error: unknown) => {
      client = undefined;
      clientPromise = undefined;
      throw error;
    });
  }

  return clientPromise;
}

export async function closeMongoConnection(): Promise<void> {
  if (!client) return;

  const connectedClient = client;
  await connectedClient.close();
  if (client === connectedClient) {
    client = undefined;
    clientPromise = undefined;
  }
}