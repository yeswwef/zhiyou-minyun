/**
 * @module-note app/api/merchant/orders/[id]/route.ts
 * 商户业务／商品订单／指定id接口。HTTP请求进入具名方法后执行校验与业务处理，再以响应返回；权限、错误码和数据范围以各分支为准。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchant } from "@/lib/roles";
import { orderInclude, toMerchantOrderDto } from "@/features/merchant/data";

/**
 * 商户操作订单：cancel（待支付 → 已取消）。
 * 核销不在这里做——核销需要顾客出示核销码，走 POST /api/merchant/orders/verify。
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardMerchant();
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, merchantId: userId },
    select: { id: true, status: true, productId: true, quantity: true, refundStatus: true },
  });
  if (!order) {
    return NextResponse.json({ ok: false, error: "订单不存在" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const action = String(body?.action ?? "");

  if (action === "cancel") {
    if (order.status !== "PENDING") {
      return NextResponse.json(
        { ok: false, error: "只有「待支付」的订单才能取消" },
        { status: 400 },
      );
    }
    const updated = await prisma.order.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: orderInclude,
    });
    return NextResponse.json({ ok: true, item: toMerchantOrderDto(updated) });
  }

  if (action === "refund-approve" || action === "refund-reject") {
    if (order.refundStatus !== "REQUESTED") {
      return NextResponse.json({ ok: false, error: "该订单没有待处理的退款申请" }, { status: 400 });
    }
    if (action === "refund-approve") {
      // 同意退款：订单取消并归还库存，同一事务内完成。
      const updated = await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: order.productId },
          data: { stock: { increment: order.quantity } },
        });
        return tx.order.update({
          where: { id },
          data: { status: "CANCELLED", refundStatus: "APPROVED", refundedAt: new Date(), refundRejectReason: null },
          include: orderInclude,
        });
      });
      return NextResponse.json({ ok: true, item: toMerchantOrderDto(updated) });
    }
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 200) : "";
    const updated = await prisma.order.update({
      where: { id },
      data: {
        refundStatus: "REJECTED",
        refundRejectReason: reason || "商户暂未通过退款申请，可联系店铺了解详情",
      },
      include: orderInclude,
    });
    return NextResponse.json({ ok: true, item: toMerchantOrderDto(updated) });
  }

  return NextResponse.json(
    { ok: false, error: "不支持的操作：核销请让顾客出示核销码" },
    { status: 400 },
  );
}
