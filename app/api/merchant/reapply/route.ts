/**
 * @module-note app/api/merchant/reapply/route.ts
 * 商户入驻审核：被驳回后，商户完善资料并可重新提交审核。
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchantRead } from "@/lib/roles";
import { writeAudit } from "@/lib/audit";

/** 重新提交入驻审核：REJECTED → PENDING，并清空驳回原因。 */
export async function POST() {
  const guard = await guardMerchantRead();
  if (!guard.ok) return guard.response;

  const user = await prisma.user.findUnique({
    where: { id: guard.userId },
    select: { merchantStatus: true, merchantName: true },
  });
  if (!user) return NextResponse.json({ ok: false, error: "账号不存在" }, { status: 404 });
  if (user.merchantStatus !== "REJECTED") {
    return NextResponse.json({ ok: false, error: "当前状态无需重新提交审核" }, { status: 400 });
  }
  if (!user.merchantName) {
    return NextResponse.json({ ok: false, error: "请先在账户设置填写店铺名称后再提交审核" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: guard.userId },
    data: { merchantStatus: "PENDING", merchantRejectReason: null },
    select: { id: true, merchantStatus: true },
  });
  await writeAudit(guard.userId, "merchant.reapply", "商户账号", guard.userId, "商户重新提交入驻审核");
  return NextResponse.json({ ok: true, data: updated });
}
