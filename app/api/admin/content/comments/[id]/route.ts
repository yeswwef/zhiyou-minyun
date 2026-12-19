/**
 * @module-note app/api/admin/content/comments/[id]/route.ts
 * 平台管理中心：删除违规社区评论接口。
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAdmin } from "@/lib/roles";
import { writeAudit } from "@/lib/audit";

/** 删除指定评论并写入审计日志。 */
export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const comment = await prisma.communityComment.findUnique({
    where: { id },
    select: { id: true, postId: true, content: true, user: { select: { username: true, nickname: true } } },
  });
  if (!comment) return NextResponse.json({ ok: false, error: "评论不存在" }, { status: 404 });

  await prisma.communityComment.delete({ where: { id } });
  revalidatePath(`/community/${comment.postId}`);
  revalidatePath("/admin/content");
  await writeAudit(guard.userId, "comment.delete", "评论", id,
    `删除 ${comment.user.nickname || comment.user.username} 的评论：${comment.content.slice(0, 60)}`);
  return NextResponse.json({ ok: true });
}
