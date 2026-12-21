﻿﻿﻿﻿﻿﻿﻿﻿﻿/**
 * @module-note app/api/admin/emergency/route.ts
 * 平台管理中心：便民应急工单查询与处置接口。
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAdminOrTicket } from "@/lib/roles";
import { writeAudit } from "@/lib/audit";

const STATUSES = ["pending", "handled", "closed"] as const;
type EmergencyStatus = (typeof STATUSES)[number];

/** 查询全部应急求助工单。 */
export async function GET() {
  const guard = await guardAdminOrTicket();
  if (!guard.ok) return guard.response;

  const [data, groups] = await Promise.all([
    prisma.emergencyRequest.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.emergencyRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const stats = { pending: 0, handled: 0, closed: 0 } as Record<EmergencyStatus, number>;
  for (const group of groups) {
    if (STATUSES.includes(group.status as EmergencyStatus)) stats[group.status as EmergencyStatus] = group._count._all;
  }
  return NextResponse.json({ ok: true, data, stats });
}

/** 标记工单为已处理或已关闭，并记录处置说明与处置人。 */
export async function PATCH(req: NextRequest) {
  const guard = await guardAdminOrTicket();
  if (!guard.ok) return guard.response;

  let body: { id?: unknown; status?: unknown; note?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  const status = typeof body.status === "string" && STATUSES.includes(body.status as EmergencyStatus)
    ? (body.status as EmergencyStatus) : null;
  if (!id || !status) return NextResponse.json({ ok: false, error: "工单或状态不合法" }, { status: 400 });

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : undefined;
  const actor = await prisma.user.findUnique({
    where: { id: guard.userId },
    select: { username: true, nickname: true },
  });
  const actorName = actor ? actor.nickname || actor.username : null;

  const data = await prisma.emergencyRequest.update({
    where: { id },
    data: {
      status,
      ...(status === "handled" ? { handledAt: new Date() } : {}),
      ...(status !== "pending" ? { handledByName: actorName } : {}),
      ...(note !== undefined ? { handleNote: note || null } : {}),
    },
    select: { id: true, status: true, handledAt: true, handleNote: true, handledByName: true },
  });
  await writeAudit(guard.userId, status === "handled" ? "emergency.handled" : "emergency.closed", "应急工单", id,
    `应急工单标记为${status === "handled" ? "已处理" : "已关闭"}${note ? `：${note}` : ""}`);
  revalidatePath("/admin/emergency");
  return NextResponse.json({ ok: true, data });
}

