/**
 * @module-note app/api/merchant/dashboard/route.ts
 * 商户业务／数据总览接口。HTTP请求进入具名方法后执行校验与业务处理，再以响应返回；权限、错误码和数据范围以各分支为准。
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchant, guardMerchantRead } from "@/lib/roles";
import { productCategoryLabel, type ProductCategoryValue } from "@/features/merchant/types";

/** 以本地日期生成 YYYY-MM-DD 键，避免 UTC 换算把凌晨订单归到前一天。 */
function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 商户经营 / 客流看板 */
export async function GET() {
  const guard = await guardMerchantRead();
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const [products, orders, enrollments, works, classes, reviews, reviewStats] = await Promise.all([
    prisma.product.findMany({
      where: { merchantId: userId },
      select: { id: true, status: true },
    }),
    prisma.order.findMany({
      where: { merchantId: userId },
      select: {
        amount: true,
        status: true,
        refundStatus: true,
        quantity: true,
        createdAt: true,
        buyer: { select: { id: true, username: true, nickname: true } },
        product: { select: { category: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.classEnrollment.findMany({
      where: { class: { is: { merchantId: userId } } },
      select: { status: true, createdAt: true },
    }),
    prisma.studioWork.count({ where: { merchantId: userId } }),
    prisma.experienceClass.count({ where: { merchantId: userId } }),
    prisma.review.findMany({
      where: { merchantId: userId, hidden: false },
      include: {
        product: { select: { title: true } },
        user: { select: { username: true, nickname: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.review.aggregate({
      where: { merchantId: userId, hidden: false },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const byStatus = { PENDING: 0, PAID: 0, VERIFIED: 0, CANCELLED: 0 };
  let revenue = 0;
  let refundCount = 0;
  let refundAmount = 0;
  for (const order of orders) {
    byStatus[order.status] += 1;
    if (order.status === "PAID" || order.status === "VERIFIED") {
      revenue += order.amount;
    }
    if (order.refundStatus === "APPROVED") {
      refundCount += 1;
      refundAmount += order.amount;
    }
  }

  // 近 7 天客流趋势
  const days: Array<{ key: string; label: string; orders: number; revenue: number; enrollments: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - i);
    days.push({
      key: localDateKey(day),
      label: `${day.getMonth() + 1}/${day.getDate()}`,
      orders: 0,
      revenue: 0,
      enrollments: 0,
    });
  }
  const dayIndex = new Map(days.map((day) => [day.key, day]));

  for (const order of orders) {
    const key = localDateKey(order.createdAt);
    const day = dayIndex.get(key);
    if (!day) continue;
    day.orders += 1;
    if (order.status === "PAID" || order.status === "VERIFIED") day.revenue += order.amount;
  }
  for (const enrollment of enrollments) {
    const key = localDateKey(enrollment.createdAt);
    const day = dayIndex.get(key);
    if (day) day.enrollments += 1;
  }

  // 游客画像：消费档位
  const buyerTotals = new Map<string, { name: string; amount: number; orders: number }>();
  for (const order of orders) {
    if (order.status !== "PAID" && order.status !== "VERIFIED") continue;
    const current = buyerTotals.get(order.buyer.id) ?? {
      name: order.buyer.nickname || order.buyer.username,
      amount: 0,
      orders: 0,
    };
    current.amount += order.amount;
    current.orders += 1;
    buyerTotals.set(order.buyer.id, current);
  }
  const buyers = [...buyerTotals.values()];
  const tiers = [
    { label: "高消费（≥500元）", count: buyers.filter((b) => b.amount >= 50000).length },
    {
      label: "中消费（100-500元）",
      count: buyers.filter((b) => b.amount >= 10000 && b.amount < 50000).length,
    },
    { label: "低消费（<100元）", count: buyers.filter((b) => b.amount < 10000).length },
  ];

  // 游客画像：类别偏好
  const categoryCount = new Map<ProductCategoryValue, number>();
  for (const order of orders) {
    const key = order.product.category;
    categoryCount.set(key, (categoryCount.get(key) ?? 0) + 1);
  }
  const categories = [...categoryCount.entries()]
    .map(([value, count]) => ({ label: productCategoryLabel(value), count }))
    .sort((a, b) => b.count - a.count);

  const topBuyers = buyers
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((buyer) => ({
      name: buyer.name,
      orders: buyer.orders,
      amountYuan: Number((buyer.amount / 100).toFixed(2)),
    }));

  return NextResponse.json({
    ok: true,
    summary: {
      productTotal: products.length,
      productPublished: products.filter((item) => item.status === "PUBLISHED").length,
      orderTotal: orders.length,
      orderByStatus: byStatus,
      revenueYuan: Number((revenue / 100).toFixed(2)),
      refundCount,
      refundAmountYuan: Number((refundAmount / 100).toFixed(2)),
      enrollmentTotal: enrollments.length,
      enrollmentPending: enrollments.filter((item) => item.status === "PENDING").length,
      workTotal: works,
      classTotal: classes,
    },
    trend: days.map((day) => ({
      label: day.label,
      orders: day.orders,
      revenueYuan: Number((day.revenue / 100).toFixed(2)),
      enrollments: day.enrollments,
    })),
    profile: { tiers, categories, topBuyers },
    reviews: {
      count: reviewStats._count._all,
      average: Number((reviewStats._avg.rating ?? 0).toFixed(1)),
      items: reviews.map((review) => ({
        id: review.id,
        rating: review.rating,
        content: review.content,
        createdAt: review.createdAt.toISOString(),
        productTitle: review.product.title,
        buyerName: review.user.nickname || review.user.username,
      })),
    },
  });
}
