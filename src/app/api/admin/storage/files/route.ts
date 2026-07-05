import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "application/pdf", "text/plain", "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/zip", "application/x-zip-compressed",
]);

const MAGIC_BYTES: Record<string, Uint8Array[]> = {
  "image/jpeg": [new Uint8Array([0xFF, 0xD8, 0xFF])],
  "image/png": [new Uint8Array([0x89, 0x50, 0x4E, 0x47])],
  "image/gif": [new Uint8Array([0x47, 0x49, 0x46])],
  "image/webp": [new Uint8Array([0x52, 0x49, 0x46, 0x46])],
  "application/pdf": [new Uint8Array([0x25, 0x50, 0x44, 0x46])],
};

function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const magic = MAGIC_BYTES[mimeType];
  if (!magic) return true;
  return magic.some((sig) => sig.every((b, i) => buffer[i] === b));
}

async function getSessionData(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  return {
    workspaceId: Number((session.user as any).workspaceId),
    userId: Number(session.user.id),
  };
}

export async function GET(req: Request) {
  const sessionData = await getSessionData(req);
  if (!sessionData) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { workspaceId } = sessionData;

  try {
    const { searchParams } = new URL(req.url);
    const folder = searchParams.get("folder");
    const search = searchParams.get("search");
    const type = searchParams.get("type");

    let query = db.WorkspaceFile.query().where("workspaceId", "=", workspaceId);
    if (folder) query = query.where("folder", "=", folder);
    if (type) query = query.where("fileType", "ILIKE", `%${type}%`);
    if (search) query = query.where("fileName", "ILIKE", `%${search}%`);
    query = query.orderBy("createdAt", "DESC").preload("uploadedBy");

    const [files, folderRows] = await Promise.all([
      query.get().catch(() => []),
      db.WorkspaceFile.query()
        .where("workspaceId", "=", workspaceId)
        .select("folder")
        .whereNotNull("folder")
        .groupBy("folder")
        .get()
        .catch(() => []),
    ]);

    return NextResponse.json({ files, folders: folderRows });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const sessionData = await getSessionData(req);
  if (!sessionData) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { workspaceId, userId } = sessionData;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const maxSize = 20 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: "File too large (max 20MB)" }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: "File type not allowed" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (!validateMagicBytes(buffer, file.type)) {
      return NextResponse.json({ error: "File content does not match declared type" }, { status: 400 });
    }

    // Check storage quota
    const quota = await db.WorkspaceQuota.get({ workspaceId }).catch(() => null);
    if (quota?.maxStorageGb) {
      const totalUsed = await db.WorkspaceFile.query()
        .where("workspaceId", "=", workspaceId)
        .sum("fileSize")
        .first()
        .catch(() => ({ sum: 0 }));
      const usedGb = ((totalUsed?.sum || 0) + file.size) / (1024 * 1024 * 1024);
      if (usedGb > quota.maxStorageGb) {
        return NextResponse.json({ error: "Storage quota exceeded" }, { status: 403 });
      }
    }

    const result = await uploadToCloudinary(buffer, {
      folder: `oryn/workspace-${workspaceId}`,
      fileName: file.name,
    });

    const description = formData.get("description") as string || undefined;
    const folder = formData.get("folder") as string || undefined;

    const entity = await db.WorkspaceFile.insert({
      workspaceId,
      uploadedById: userId,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      fileUrl: result.secureUrl,
      cloudinaryPublicId: result.publicId,
      description,
      folder,
    });

    return NextResponse.json(entity, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const sessionData = await getSessionData(req);
  if (!sessionData) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { workspaceId } = sessionData;

  try {
    const body = await req.json();
    const { id, fileName, description, folder, tags } = body;
    if (!id) return NextResponse.json({ error: "File ID required" }, { status: 400 });

    await db.WorkspaceFile.update(
      { id, workspaceId },
      { fileName, description, folder, tags }
    );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const sessionData = await getSessionData(req);
  if (!sessionData) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { workspaceId } = sessionData;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "File ID required" }, { status: 400 });

    const file = await db.WorkspaceFile.query()
      .where("id", "=", Number(id))
      .where("workspaceId", "=", workspaceId)
      .first();
    if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (file.cloudinaryPublicId) {
      await deleteFromCloudinary(file.cloudinaryPublicId).catch(() => {});
    }

    await db.WorkspaceFile.delete({ id: Number(id), workspaceId });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
