/**
 * @module-note lib/roles.ts
 * 公共服务层：被页面或接口复用；涉及数据库、会话和基础设施的逻辑应留在服务端。
 */
import { NextResponse } from "next/server";
import { getSessionUserId } from "./auth";
import { prisma } from "./db";

export type GuardResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

/**
 * 游客端写操作守卫。
 * - 未登录 → 401
 * - 商户账号（role = B）→ 403，商户端账号不能使用游客端功能
 */
export async function guardVisitor(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 }),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  if (user?.role !== "C") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "当前账号不能使用游客端功能" },
        { status: 403 },
      ),
    };
  }

  return { ok: true, userId };
}

/**
 * 校验后台管理员身份，返回用户ID或拒绝响应。
 * 数据库操作：prisma.user.findUnique；注意相应的归属过滤与事务边界。
 * 依赖当前会话身份，匿名访问和角色限制由下方分支处理。
 */
export async function guardAdmin(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "请先登录管理员账号" }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, disabledAt: true } });
  if (!user || user.disabledAt) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "账号不可用，请重新登录" }, { status: 401 }) };
  }
  if (user.role !== "ADMIN") {
    return { ok: false, response: NextResponse.json({ ok: false, error: "无平台管理员权限" }, { status: 403 }) };
  }
  return { ok: true, userId };
}

/** 景点管理员守卫：只允许 TICKET_ADMIN 维护场馆、票务、预约核销与应急工单。 */export async function guardTicketAdmin(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "请先登录景点管理员账号" }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, disabledAt: true } });
  if (!user || user.disabledAt) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "账号不可用，请重新登录" }, { status: 401 }) };
  }
  if (user.role !== "TICKET_ADMIN") {
    return { ok: false, response: NextResponse.json({ ok: false, error: "无景点管理员权限" }, { status: 403 }) };
  }
  return { ok: true, userId };
}

/** 平台管理员与景点管理员均可访问的运营守卫，用于应急工单等协同事项。 */
export async function guardAdminOrTicket(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "请先登录管理员账号" }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, disabledAt: true } });
  if (!user || user.disabledAt) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "账号不可用，请重新登录" }, { status: 401 }) };
  }
  if (user.role !== "ADMIN" && user.role !== "TICKET_ADMIN") {
    return { ok: false, response: NextResponse.json({ ok: false, error: "无后台权限" }, { status: 403 }) };
  }
  return { ok: true, userId };
}

/** 商户读取守卫：只要求 B 端账号，审核中的店铺仍可查看自己的数据。 */
export async function guardMerchantRead(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, disabledAt: true },
  });
  if (!user || user.disabledAt) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "账号不可用，请重新登录" }, { status: 401 }) };
  }
  if (user.role !== "B") {
    return { ok: false, response: NextResponse.json({ ok: false, error: "当前账号不是商户账号" }, { status: 403 }) };
  }
  return { ok: true, userId };
}

/**
 * 商户守卫：要求 B 端账号且入驻审核通过。
 * 存量商户迁移时已置为 APPROVED，因此仅在明确处于待审核 / 被驳回时拦截。
 */
export async function guardMerchant(): Promise<GuardResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, disabledAt: true, merchantStatus: true },
  });
  if (!user || user.disabledAt) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "账号不可用，请重新登录" }, { status: 401 }) };
  }
  if (user.role !== "B") {
    return { ok: false, response: NextResponse.json({ ok: false, error: "当前账号不是商户账号" }, { status: 403 }) };
  }
  if (user.merchantStatus && user.merchantStatus !== "APPROVED") {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "店铺正在审核中，审核通过后才能上架内容" }, { status: 403 }),
    };
  }
  return { ok: true, userId };
}
