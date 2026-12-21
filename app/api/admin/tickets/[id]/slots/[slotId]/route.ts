/**
 * @module-note app/api/admin/tickets/[id]/slots/[slotId]/route.ts
 * 景点服务：单个预约时段的容量调整、开放/关闭与删除。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardTicketAdmin } from "@/lib/roles";
import { slotDto } from "@/features/tickets/data";
import { invalidateTicketCatalogCache } from "@/features/tickets/resilience";
import { writeAudit } from "@/lib/audit";

/** 调整时段容量或开放状态。 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; slotId: string }> },
) {
  const guard = await guardTicketAdmin();
  if (!guard.ok) return guard.response;

  const { id, slotId } = await context.params;
  const body = await request.json().catch(() => null);

  const slot = await prisma.ticketSlot.findFirst({
    where: { id: slotId, ticketItemId: id },
    select: { id: true, bookedCount: true, capacity: true },
  });
  if (!slot) return NextResponse.json({ ok: false, error: "预约时段不存在" }, { status: 404 });

  const data: { status?: "OPEN" | "CLOSED"; capacity?: number } = {};

  if (body?.status !== undefined) {
    if (body.status !== "OPEN" && body.status !== "CLOSED") {
      return NextResponse.json({ ok: false, error: "时段状态不合法" }, { status: 400 });
    }
    data.status = body.status;
  }
  if (body?.capacity !== undefined) {
    const capacity = Math.floor(Number(body.capacity));
    if (!Number.isFinite(capacity) || capacity < 1) {
      return NextResponse.json({ ok: false, error: "容量必须是不小于 1 的整数" }, { status: 400 });
    }
    if (capacity < slot.bookedCount) {
      return NextResponse.json({ ok: false, error: `容量不能小于已预约人数 ${slot.bookedCount}` }, { status: 400 });
    }
    data.capacity = capacity;
  }
  if (!Object.keys(data).length) {
    return NextResponse.json({ ok: false, error: "没有需要更新的内容" }, { status: 400 });
  }

  const item = await prisma.ticketSlot.update({ where: { id: slotId }, data });
  await invalidateTicketCatalogCache();
  await writeAudit(
    guard.userId,
    "ticket.slot.update",
    "预约时段",
    slotId,
    `时段${data.status ? `状态改为${data.status}` : ""}${data.capacity ? `容量改为${data.capacity}` : ""}`,
  );
  return NextResponse.json({ ok: true, item: slotDto(item) });
}

/** 删除无有效预约的时段；已有预约的时段应改为关闭。 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; slotId: string }> },
) {
  const guard = await guardTicketAdmin();
  if (!guard.ok) return guard.response;

  const { id, slotId } = await context.params;
  const slot = await prisma.ticketSlot.findFirst({
    where: { id: slotId, ticketItemId: id },
    select: { id: true },
  });
  if (!slot) return NextResponse.json({ ok: false, error: "预约时段不存在" }, { status: 404 });

  const activeBookings = await prisma.ticketBooking.count({
    where: { slotId, status: { in: ["CONFIRMED", "VERIFIED"] } },
  });
  if (activeBookings > 0) {
    return NextResponse.json(
      { ok: false, error: "该时段已有有效预约，不能删除，可改为关闭时段" },
      { status: 400 },
    );
  }

  await prisma.ticketSlot.delete({ where: { id: slotId } });
  await invalidateTicketCatalogCache();
  await writeAudit(guard.userId, "ticket.slot.delete", "预约时段", slotId, "删除预约时段");
  return NextResponse.json({ ok: true });
}
