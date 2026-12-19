/**
 * @module-note app/api/admin/users/route.ts
 * 平台管理中心：用户列表、角色调整与账号注销/恢复接口。
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAdmin } from "@/lib/roles";
import { writeAudit } from "@/lib/audit";

const ROLES = ["C", "B", "ADMIN", "TICKET_ADMIN"] as const;
type AdminRole = (typeof ROLES)[number];

const userSelect = {
  id: true,
  username: true,
  nickname: true,
  role: true,
  merchantName: true,
  disabledAt: true,
  createdAt: true,
  _count: { select: { communityPosts: true, buyerOrders: true, merchantOrders: true, ticketBookings: true, products: true, favorites: true, studioWorks: true, experienceClasses: true } },
} as const;

/** 查询用户列表，附带内容、订单、预约与商品数量。 */
export async function GET(req: NextRequest) {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;

  const keyword = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 40);
  const roleParam = req.nextUrl.searchParams.get("role") || "";
  const role = ROLES.includes(roleParam as AdminRole) ? (roleParam as AdminRole) : undefined;

  const [data, total, groups] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...(role ? { role } : {}),
        ...(keyword
          ? { OR: [{ username: { contains: keyword } }, { nickname: { contains: keyword } }, { merchantName: { contains: keyword } }] }
          : {}),
      },
      select: userSelect,
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.user.count(),
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
  ]);

  const stats = { C: 0, B: 0, ADMIN: 0, TICKET_ADMIN: 0 } as Record<AdminRole, number>;
  for (const group of groups) stats[group.role] = group._count._all;

  return NextResponse.json({ ok: true, data, total, stats, selfId: guard.userId });
}

/** 注销或恢复其他端账号；账号角色创建后不可变更。 */
export async function PATCH(req: NextRequest) {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;

  let body: { id?: unknown; action?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 }); }

  const id = typeof body.id === "string" ? body.id : "";
  const action = body.action === "disable" || body.action === "enable" ? body.action : null;
  if (!id) return NextResponse.json({ ok: false, error: "用户不合法" }, { status: 400 });
  if (id === guard.userId) return NextResponse.json({ ok: false, error: "不能操作自己的账号" }, { status: 400 });
  if (!action) return NextResponse.json({ ok: false, error: "账号角色创建后不可变更，仅支持注销或恢复账号" }, { status: 400 });

  const target = await prisma.user.findUnique({
    where: { id },
    select: { role: true, username: true, nickname: true, merchantName: true, disabledAt: true },
  });
  if (!target) return NextResponse.json({ ok: false, error: "用户不存在" }, { status: 404 });
  if (target.role === "ADMIN") {
    return NextResponse.json({ ok: false, error: "平台管理员账号不能在此调整或注销" }, { status: 400 });
  }

  if (action === "disable" && target.role === "B") {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id }, data: { disabledAt: new Date() }, select: userSelect });
      const products = await tx.product.updateMany({ where: { merchantId: id, status: "PUBLISHED" }, data: { status: "DRAFT" } });
      const classes = await tx.experienceClass.updateMany({ where: { merchantId: id, status: "PUBLISHED" }, data: { status: "DRAFT" } });
      return { user, products: products.count, classes: classes.count };
    });
    revalidatePath("/admin/users");
    revalidatePath("/admin/commerce");
    revalidatePath("/shop");
    revalidatePath("/learn");
    revalidatePath("/b/dashboard");
    await writeAudit(guard.userId, "user.disable", "用户", id,
      `注销商户 ${target.nickname || target.username}，自动下架 ${result.products} 件商品、${result.classes} 门课程`);
    return NextResponse.json({
      ok: true,
      data: result.user,
      drafted: { products: result.products, classes: result.classes },
      message: `已注销账号并自动下架 ${result.products} 件商品、${result.classes} 门课程`,
    });
  }

  const data = await prisma.user.update({
    where: { id },
    data: { disabledAt: action === "disable" ? new Date() : null },
    select: userSelect,
  });
  revalidatePath("/admin/users");
  revalidatePath("/admin/commerce");
  await writeAudit(guard.userId, action === "disable" ? "user.disable" : "user.enable", "用户", id,
    `${action === "disable" ? "注销" : "恢复"}账号 ${target.nickname || target.username}`);
  return NextResponse.json({
    ok: true,
    data,
    message: action === "enable" && target.role === "B" ? "已恢复账号，原已下架的商品与课程需商户重新上架" : undefined,
  });
}
