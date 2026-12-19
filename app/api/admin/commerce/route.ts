/**
 * @module-note app/api/admin/commerce/route.ts
 * 平台管理中心：商户、商品与全平台订单接口。
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAdmin } from "@/lib/roles";
import { writeAudit } from "@/lib/audit";

/** 查询商户、商品与订单，并给出交易概览。 */
export async function GET() {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;

  const [merchants, products, orders, revenue, reviews, pendingRefunds] = await Promise.all([
    prisma.user.findMany({
      where: { role: "B" },
      select: {
        id: true, username: true, nickname: true, merchantName: true, createdAt: true,
        merchantStatus: true, merchantRejectReason: true,
        _count: { select: { products: true, merchantOrders: true, studioWorks: true, experienceClasses: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.findMany({
      include: {
        merchant: { select: { username: true, nickname: true, merchantName: true } },
        _count: { select: { orders: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.findMany({
      include: {
        product: { select: { title: true, price: true, unit: true } },
        merchant: { select: { username: true, nickname: true, merchantName: true } },
        buyer: { select: { username: true, nickname: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.aggregate({ _sum: { amount: true }, where: { status: { in: ["PAID", "VERIFIED"] } } }),
    prisma.review.findMany({
      include: {
        product: { select: { title: true } },
        user: { select: { username: true, nickname: true } },
        merchant: { select: { username: true, nickname: true, merchantName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.count({ where: { refundStatus: "REQUESTED" } }),
  ]);

  const paidOrders = orders.filter((order) => order.status === "PAID" || order.status === "VERIFIED");
  return NextResponse.json({
    ok: true,
    merchants,
    products,
    orders,
    reviews,
    stats: {
      merchants: merchants.length,
      products: products.length,
      orders: orders.length,
      paidOrders: paidOrders.length,
      revenue: revenue._sum.amount ?? 0,
      pendingRefunds,
    },
  });
}

/** 上架或下架商品；或审核商户入驻。订单只读，避免与商户核销流程冲突。 */
export async function PATCH(req: NextRequest) {
  const guard = await guardAdmin();
  if (!guard.ok) return guard.response;

  let body: { id?: unknown; status?: unknown; action?: unknown; reason?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ ok: false, error: "记录不合法" }, { status: 400 });

  const action = typeof body.action === "string" ? body.action : "";
  if (action === "merchant-approve" || action === "merchant-reject") {
    const target = await prisma.user.findUnique({ where: { id }, select: { role: true, merchantStatus: true } });
    if (!target || target.role !== "B") {
      return NextResponse.json({ ok: false, error: "商户账号不存在" }, { status: 404 });
    }
    const reason = String(body.reason ?? "").trim().slice(0, 200);
    const data = await prisma.user.update({
      where: { id },
      data: action === "merchant-approve"
        ? { merchantStatus: "APPROVED", merchantRejectReason: null }
        : { merchantStatus: "REJECTED", merchantRejectReason: reason || "资料不完整，请补充后重新提交" },
      select: { id: true, merchantStatus: true, merchantRejectReason: true },
    });
    revalidatePath("/admin/commerce");
    revalidatePath("/b/dashboard");
    await writeAudit(guard.userId, action === "merchant-approve" ? "merchant.approve" : "merchant.reject", "商户", id,
      action === "merchant-approve" ? "通过商户入驻申请" : `驳回商户入驻：${reason || "资料不完整"}`);
    return NextResponse.json({ ok: true, data });
  }

  if (action === "review-hide" || action === "review-show") {
    const hidden = action === "review-hide";
    const review = await prisma.review.update({
      where: { id },
      data: { hidden },
      select: { id: true, hidden: true },
    });
    revalidatePath("/shop");
    revalidatePath("/admin/commerce");
    await writeAudit(guard.userId, hidden ? "review.hide" : "review.show", "商品评价", id,
      hidden ? "隐藏商品评价" : "恢复商品评价");
    return NextResponse.json({ ok: true, data: review });
  }

  const status = body.status === "PUBLISHED" || body.status === "DRAFT" ? body.status : null;
  if (!status) return NextResponse.json({ ok: false, error: "商品或状态不合法" }, { status: 400 });

  const data = await prisma.product.update({ where: { id }, data: { status }, select: { id: true, status: true, title: true } });
  revalidatePath("/shop");
  revalidatePath("/admin/commerce");
  await writeAudit(guard.userId, status === "PUBLISHED" ? "product.publish" : "product.draft", "商品", id,
    `${status === "PUBLISHED" ? "上架" : "下架"}商品：${data.title}`);
  return NextResponse.json({ ok: true, data });
}
