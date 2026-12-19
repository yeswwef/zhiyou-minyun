/**
 * @module-note app/api/admin/content/posts/[id]/route.ts
 * 平台管理中心：单条社区内容详情（含图片与评论）查询接口。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardAdmin } from "@/lib/roles";

/** 查询指定帖子的完整内容、图片与最近评论。 */
export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const post = await prisma.communityPost.findUnique({
    where: { id },
    include: {
      user: { select: { username: true, nickname: true, role: true } },
      resource: { select: { title: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" } },
      comments: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { user: { select: { username: true, nickname: true } } },
      },
      _count: { select: { likes: true, comments: true, favorites: true } },
    },
  });
  if (!post) return NextResponse.json({ ok: false, error: "内容不存在" }, { status: 404 });
  return NextResponse.json({ ok: true, data: post });
}
