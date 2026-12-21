/**
 * @module-note app/api/admin/venues/[id]/route.ts
 * 景点服务：场馆资料编辑。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardTicketAdmin } from "@/lib/roles";
import { invalidateTicketCatalogCache } from "@/features/tickets/resilience";
import { writeAudit } from "@/lib/audit";

const VENUE_TYPES = ["SCENIC", "MUSEUM", "PERFORMANCE"] as const;
type VenueType = (typeof VENUE_TYPES)[number];

/** 更新场馆名称、类型、地址、联系方式与封面。 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await guardTicketAdmin();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);

  const exists = await prisma.venue.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ ok: false, error: "场馆不存在" }, { status: 404 });

  const data: {
    name?: string;
    type?: VenueType;
    address?: string;
    contact?: string | null;
    image?: string | null;
  } = {};

  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return NextResponse.json({ ok: false, error: "场馆名称不能为空" }, { status: 400 });
    data.name = name.slice(0, 60);
  }
  if (body?.address !== undefined) {
    const address = String(body.address).trim();
    if (!address) return NextResponse.json({ ok: false, error: "场馆地址不能为空" }, { status: 400 });
    data.address = address.slice(0, 120);
  }
  if (body?.type !== undefined) {
    if (!VENUE_TYPES.includes(body.type as VenueType)) {
      return NextResponse.json({ ok: false, error: "场馆类型不合法" }, { status: 400 });
    }
    data.type = body.type as VenueType;
  }
  if (body?.contact !== undefined) data.contact = String(body.contact ?? "").trim().slice(0, 40) || null;
  if (body?.image !== undefined) data.image = String(body.image ?? "").trim().slice(0, 300) || null;

  if (!Object.keys(data).length) {
    return NextResponse.json({ ok: false, error: "没有需要更新的内容" }, { status: 400 });
  }

  const item = await prisma.venue.update({ where: { id }, data });
  await invalidateTicketCatalogCache();
  await writeAudit(guard.userId, "venue.update", "场馆", id, `更新场馆资料：${item.name}`);
  return NextResponse.json({ ok: true, item });
}
