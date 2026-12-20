import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var _mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global._mongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global._mongooseCache) {
  global._mongooseCache = cached;
}

function redactUri(uri: string): string {
  return uri.replace(/:\/\/([^:@]+):([^@]+)@/, "://$1:***@");
}

export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    console.warn(
      "[MongoDB] MONGODB_URI is missing or empty. Set it in .env or .env.local and restart `npm run dev`."
    );
    throw new Error(
      "MONGODB_URI is not set. Add it to .env or .env.local and restart `npm run dev`."
    );
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    console.info(`[MongoDB] Connecting to ${redactUri(uri)} ...`);
    cached.promise = mongoose.connect(uri, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
    });
  }

  try {
    cached.conn = await cached.promise;
    console.info(
      `[MongoDB] Connected successfully (database: "${cached.conn.connection.name}")`
    );
  } catch (err) {
    cached.promise = null;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[MongoDB] Connection failed: ${message}`);
    throw err;
  }

  return cached.conn;
}
