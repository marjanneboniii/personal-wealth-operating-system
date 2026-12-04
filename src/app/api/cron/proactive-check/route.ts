import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runProactiveCheckAllUsers, runProactiveCheckForUser } from "@/features/assistant/proactive";

export const dynamic = "force-dynamic";

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const headerSecret = req.headers.get("x-cron-secret")?.trim() || "";
  return bearer === secret || headerSecret === secret;
}

async function handleProactiveCheck(req: Request) {
  if (isAuthorizedCron(req)) {
    const summary = await runProactiveCheckAllUsers();
    return NextResponse.json({ ok: true, mode: "cron", ...summary });
  }

  const user = await getCurrentUser().catch(() => null);
  if (!user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const result = await runProactiveCheckForUser(user.id);
  return NextResponse.json({ ok: true, mode: "user", ...result });
}

export async function GET(req: Request) {
  return handleProactiveCheck(req);
}

export async function POST(req: Request) {
  return handleProactiveCheck(req);
}
