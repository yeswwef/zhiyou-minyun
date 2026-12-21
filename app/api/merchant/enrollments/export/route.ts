/**
 * @module-note app/api/merchant/enrollments/export/route.ts
 * 商户报名记录导出为 CSV（按课程可选筛选）。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardMerchantRead } from "@/lib/roles";
import { ENROLLMENT_STATUS_LABELS, type EnrollmentStatusValue } from "@/features/merchant/types";

/** 转义 CSV 单元格，避免逗号、引号与换行破坏结构。 */
function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 导出报名记录 CSV，带 BOM 以便 Excel 正常显示中文。 */
export async function GET(request: NextRequest) {
  const guard = await guardMerchantRead();
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const classId = request.nextUrl.searchParams.get("classId") || undefined;
  const enrollments = await prisma.classEnrollment.findMany({
    where: { class: { is: { merchantId: userId } }, ...(classId ? { classId } : {}) },
    include: {
      user: { select: { username: true, nickname: true } },
      class: { select: { title: true, schedule: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });

  const header = ["报名时间", "学员", "账号", "课程", "上课时间", "联系方式", "状态", "备注"];
  const rows = enrollments.map((item) => [
    item.createdAt.toLocaleString("zh-CN"),
    item.user.nickname || item.user.username,
    item.user.username,
    item.class.title,
    item.class.schedule,
    item.contact ?? "",
    ENROLLMENT_STATUS_LABELS[item.status as EnrollmentStatusValue] ?? item.status,
    item.remark ?? "",
  ]);
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="enrollments.csv"',
    },
  });
}
