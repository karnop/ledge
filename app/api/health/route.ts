import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getOrCreateSettings } from "@/models/Settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    const cwd = process.cwd();
    const envFiles = [".env.local", ".env"].filter((file) =>
      fs.existsSync(path.join(cwd, file))
    );

    const hint =
      envFiles.length > 0
        ? `Found ${envFiles.join(", ")} in ${cwd}, but process.env.MONGODB_URI is empty. Restart \`npm run dev\` after adding/editing env files, and verify the key is spelled MONGODB_URI.`
        : `No .env or .env.local file found in ${cwd}. Copy .env.example to .env.local, set MONGODB_URI, and restart \`npm run dev\`.`;

    console.warn(`[Health] MongoDB not configured — ${hint}`);

    return NextResponse.json({
      ok: false,
      status: "not_configured",
      message: hint,
    });
  }

  try {
    const conn = await connectDB();
    let societyName = "Dhan Sanchay TCCS";
    try {
      const settings = await getOrCreateSettings();
      if (settings.societyName) societyName = settings.societyName;
    } catch {
      // Keep default if settings lookup fails
    }
    return NextResponse.json({
      ok: true,
      status: "connected",
      database: conn.connection.name,
      societyName,
      message: `Connected to ${conn.connection.name}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to connect to MongoDB";
    console.error(`[Health] MongoDB connection error — ${message}`);
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        message,
      },
      { status: 500 }
    );
  }
}
