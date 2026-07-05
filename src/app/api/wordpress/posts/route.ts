import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wsId = Number(session.user.workspaceId);
  const { searchParams } = new URL(req.url);

  let query = db.WordpressPost.query()
    .preload("site")
    .join("wordpress_sites", "wordpress_posts.wordpressSiteId", "=", "wordpress_sites.id")
    .where("wordpress_sites.workspaceId", "=", wsId);

  const siteId = searchParams.get("wordpressSiteId");
  if (siteId) query = query.where("wordpress_posts.wordpressSiteId", "=", Number(siteId));

  const status = searchParams.get("status");
  if (status) query = query.where("wordpress_posts.status", "=", status);

  const posts = await query.orderBy("wordpress_posts.createdAt", "DESC").get();
  return NextResponse.json(posts);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const post = await db.WordpressPost.insert({
    wordpressSiteId: body.wordpressSiteId,
    title: body.title,
    contentHtml: body.contentHtml,
    status: body.status || "draft",
    scheduledAt: body.scheduledAt,
    categories: body.categories,
    tags: body.tags,
    featuredImageUrl: body.featuredImageUrl,
  });

  return NextResponse.json(post, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id: _id } = body;

  const allowed: Record<string, unknown> = {};
  if (body.title !== undefined) allowed.title = body.title;
  if (body.contentHtml !== undefined) allowed.contentHtml = body.contentHtml;
  if (body.status !== undefined) allowed.status = body.status;
  if (body.scheduledAt !== undefined) allowed.scheduledAt = body.scheduledAt;
  if (body.categories !== undefined) allowed.categories = body.categories;
  if (body.tags !== undefined) allowed.tags = body.tags;
  if (body.featuredImageUrl !== undefined) allowed.featuredImageUrl = body.featuredImageUrl;

  await db.WordpressPost.update({ id: Number(_id) }, allowed);

  return NextResponse.json({ success: true });
}
