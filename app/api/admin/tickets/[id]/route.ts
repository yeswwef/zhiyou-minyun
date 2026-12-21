/**
 * @module-note app/api/admin/tickets/[id]/route.ts
 * 景点服务：票务项目资料编辑与开放状态切换。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardTicketAdmin } from "@/lib/roles";
import { invalidateTicketCatalogCache } from "@/features/tickets/resilience";
import { writeAudit } from "@/lib/audit";

const STATUSES = ["DRAFT", "OPEN", "PAUSED", "CLOSED"] as const;
type TicketStatusValue = (typeof STATUSES)[number];

/** 更新票务项目的标题、摘要、介绍、须知、封面或开放状态。 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await guardTicketAdmin();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);

  const exists = await prisma.ticketItem.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ ok: false, error: "票务项目不存在" }, { status: 404 });

  const data: {
    status?: TicketStatusValue;
    title?: string;
    summary?: string;
    description?: string | null;
    notice?: string | null;
    image?: string | null;
  } = {};

  if (body?.status !== undefined) {
    if (!STATUSES.includes(body.status as TicketStatusValue)) {
      return NextResponse.json({ ok: false, error: "票务项目状态不合法" }, { status: 400 });
    }
    data.status = body.status as TicketStatusValue;
  }
  if (body?.title !== undefined) {
    const title = String(body.title).trim();
    if (!title) return NextResponse.json({ ok: false, error: "项目名称不能为空" }, { status: 400 });
    data.title = title.slice(0, 80);
  }
  if (body?.summary !== undefined) {
    const summary = String(body.summary).trim();
    if (!summary) return NextResponse.json({ ok: false, error: "项目摘要不能为空" }, { status: 400 });
    data.summary = summary.slice(0, 400);
  }
  if (body?.description !== undefined) data.description = String(body.description ?? "").trim().slice(0, 2000) || null;
  if (body?.notice !== undefined) data.notice = String(body.notice ?? "").trim().slice(0, 1000) || null;
  if (body?.image !== undefined) data.image = String(body.image ?? "").trim().slice(0, 300) || null;

  if (!Object.keys(data).length) {
    return NextResponse.json({ ok: false, error: "没有需要更新的内容" }, { status: 400 });
  }

  const item = await prisma.ticketItem.update({ where: { id }, data, include: { venue: true } });
  await invalidateTicketCatalogCache();
  await writeAudit(guard.userId, "ticket.update", "票务项目", id, `更新票务项目：${item.title}`);
  return NextResponse.json({ ok: true, item });
}
