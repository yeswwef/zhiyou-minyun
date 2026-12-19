/**
 * @module-note app/api/orders/[id]/review/route.ts
 * 商品订单评价：买家对已支付或已核销的订单提交一次评分与文字评价。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardVisitor } from "@/lib/roles";

/** 提交订单评价；每个订单仅允许一条。 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardVisitor();
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const rating = Math.floor(Number(body?.rating));
  const content = String(body?.content ?? "").trim();

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ ok: false, error: "请选择 1-5 星评分" }, { status: 400 });
  }
  if (content.length < 2) {
    return NextResponse.json({ ok: false, error: "请填写至少 2 个字的评价内容" }, { status: 400 });
  }

  const order = await prisma.order.findFirst({
    where: { id, buyerId: guard.userId },
    select: { id: true, status: true, productId: true, merchantId: true, review: { select: { id: true } } },
  });
  if (!order) {
    return NextResponse.json({ ok: false, error: "订单不存在" }, { status: 404 });
  }
  if (order.status !== "PAID" && order.status !== "VERIFIED") {
    return NextResponse.json({ ok: false, error: "订单完成支付后才能评价" }, { status: 400 });
  }
  if (order.review) {
    return NextResponse.json({ ok: false, error: "该订单已评价" }, { status: 409 });
  }

  const review = await prisma.review.create({
    data: {
      orderId: order.id,
      productId: order.productId,
      userId: guard.userId,
      merchantId: order.merchantId,
      rating,
      content: content.slice(0, 500),
    },
    select: { id: true, rating: true, content: true, createdAt: true },
  });

  return NextResponse.json({ ok: true, review: { ...review, createdAt: review.createdAt.toISOString() } }, { status: 201 });
}
