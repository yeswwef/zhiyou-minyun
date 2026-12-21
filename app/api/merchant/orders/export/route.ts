/**
 * @module-note app/api/merchant/orders/export/route.ts
 * 商户订单导出为 CSV，筛选条件与订单列表一致。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchantRead } from "@/lib/roles";
import { orderInclude } from "@/features/merchant/data";
import {
  REFUND_STATUS_LABELS,
  orderStatusLabel,
  type OrderStatusValue,
  type RefundStatusValue,
} from "@/features/merchant/types";

const STATUSES = ["PENDING", "PAID", "VERIFIED", "CANCELLED"] as const;

/** 转义 CSV 单元格，避免逗号、引号与换行破坏结构。 */
function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 与订单列表一致的日期范围起始时间。 */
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

/** 导出订单 CSV（带 BOM，Excel 可直接打开中文）。 */
export async function GET(request: NextRequest) {
  const guard = await guardMerchantRead();
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  const keyword = params.get("q")?.trim();
  const since = rangeStart(params.get("range"));

  const orders = await prisma.order.findMany({
    where: {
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
    },
    include: orderInclude,
    orderBy: { createdAt: "desc" },
    take: 2000,
  });

  const header = ["订单号", "商品", "买家", "数量", "金额（元）", "订单状态", "退款状态", "退款原因", "退款驳回原因", "下单时间", "核销时间"];
  const rows = orders.map((order) => [
    order.orderNo,
    order.product.title,
    order.buyer.nickname || order.buyer.username,
    order.quantity,
    (order.amount / 100).toFixed(2),
    orderStatusLabel({
      status: order.status as OrderStatusValue,
      refundStatus: (order.refundStatus as RefundStatusValue) ?? "NONE",
    }),
    REFUND_STATUS_LABELS[(order.refundStatus as RefundStatusValue) ?? "NONE"] || "",
    order.refundReason ?? "",
    order.refundRejectReason ?? "",
    order.createdAt.toLocaleString("zh-CN"),
    order.verifiedAt ? order.verifiedAt.toLocaleString("zh-CN") : "",
  ]);
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="orders.csv"',
    },
  });
}
