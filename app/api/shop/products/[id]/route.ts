/**
 * @module-note app/api/shop/products/[id]/route.ts
 * 商城／商品／指定id接口。HTTP请求进入具名方法后执行校验与业务处理，再以响应返回；权限、错误码和数据范围以各分支为准。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { productInclude, toProductDto } from "@/features/merchant/data";

/** C 端：商品详情 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [product, reviews, reviewStats] = await Promise.all([
    prisma.product.findFirst({
      where: { id, status: "PUBLISHED", merchant: { disabledAt: null } },
      include: productInclude,
    }),
    prisma.review.findMany({
      where: { productId: id, hidden: false },
      include: { user: { select: { id: true, username: true, nickname: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.review.aggregate({ where: { productId: id, hidden: false }, _avg: { rating: true }, _count: { _all: true } }),
  ]);

  if (!product) {
    return NextResponse.json({ ok: false, error: "商品不存在或已下架" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    item: toProductDto(product),
    reviews: reviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      content: review.content,
      createdAt: review.createdAt.toISOString(),
      user: review.user,
    })),
    reviewStats: {
      count: reviewStats._count._all,
      average: reviewStats._avg.rating ?? 0,
    },
  });
}
