import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;
  const profile = await db.CompanyProfile.get({ workspaceId: wsId });
  return NextResponse.json(profile || {});
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;
  const body = await req.json();
  const allowed = ["companyName", "logoUrl", "logoBase64", "tagline", "address", "phone", "email", "website", "brandColor", "letterheadTitle", "letterheadSubtitle", "letterheadFooter", "letterheadLogoAlign", "socialLinks"];
  const update: Record<string, unknown> = {};
  for (const k of allowed) {
    if (body[k] !== undefined) update[k] = body[k];
  }
  const existing = await db.CompanyProfile.get({ workspaceId: wsId });
  if (existing) {
    await db.CompanyProfile.update({ workspaceId: wsId }, update);
  } else {
    await db.CompanyProfile.insert({ workspaceId: wsId, ...update });
  }
  return NextResponse.json({ success: true });
}
