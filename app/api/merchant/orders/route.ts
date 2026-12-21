/**
 * @module-note app/api/merchant/orders/route.ts
 * 商户业务／商品订单接口：支持状态、关键词、日期范围筛选与分页。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchantRead } from "@/lib/roles";
import { orderInclude, toMerchantOrderDto } from "@/features/merchant/data";

const STATUSES = ["PENDING", "PAID", "VERIFIED", "CANCELLED"] as const;

/** 按日期范围生成本地起始时间：today 为今天零点，7d 为近 7 天零点。 */
function rangeStart(range: string | null) {
  if (range === "today") {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }
  if (range === "7d") {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - 6);
    return date;
  }
  return null;
}

/** 读取商户订单：支持状态、关键词、日期范围与分页。 */
export async function GET(request: NextRequest) {
  const guard = await guardMerchantRead();
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  const keyword = params.get("q")?.trim();
  const since = rangeStart(params.get("range"));
  const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
  const pageSize = Math.min(50, Math.max(5, Math.floor(Number(params.get("pageSize")) || 10)));

  const where = {
    merchantId: userId,
    ...(status && STATUSES.includes(status as (typeof STATUSES)[number])
      ? { status: status as (typeof STATUSES)[number] }
      : {}),
    ...(since ? { createdAt: { gte: since } } : {}),
    ...(keyword
      ? {
          OR: [
            { orderNo: { contains: keyword } },
            { product: { is: { title: { contains: keyword } } } },
          ],
        }
      : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    ok: true,
    data: orders.map(toMerchantOrderDto),
    total,
    page,
    pageSize,
  });
}
