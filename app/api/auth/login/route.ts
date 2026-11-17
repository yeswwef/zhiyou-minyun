/**
 * @module-note app/api/auth/login/route.ts
 * 身份认证／登录注册接口。HTTP请求进入具名方法后执行校验与业务处理，再以响应返回；权限、错误码和数据范围以各分支为准。
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  createSessionToken,
  SESSION_COOKIE_LEGACY_NAMES,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifyPassword,
} from "@/lib/auth";

/** 清掉历史同名 Cookie，避免旧 Path 覆盖或遮蔽新会话。 */
function expireSessionCookies(response: NextResponse) {
  for (const name of SESSION_COOKIE_LEGACY_NAMES) {
    for (const path of ["/", "/admin"]) {
      response.headers.append(
        "Set-Cookie",
        `${name}=; Path=${path}; Max-Age=0; HttpOnly; SameSite=Lax`,
      );
    }
  }
  // 新名称理论上不会出现在 /admin，但顺手清理一次；绝不能删 / 下的主 Cookie。
  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; Path=/admin; Max-Age=0; HttpOnly; SameSite=Lax`,
  );
}

/**
 * 提交或创建身份认证／登录注册数据，处理对应 POST 请求。
 * 数据库操作：prisma.user.findUnique；注意相应的归属过滤与事务边界。
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const username = String(body?.username ?? "").trim();
  const password = String(body?.password ?? "");
  const endpoint = String(body?.endpoint ?? "");

  if (!username || !password) {
    return NextResponse.json(
      { ok: false, error: "请输入用户名和密码" },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { ok: false, error: "用户名或密码错误" },
      { status: 401 },
    );
  }
  if (user.disabledAt) {
    return NextResponse.json(
      { ok: false, error: "该账号已被平台注销，请联系管理员" },
      { status: 403 },
    );
  }
  const expectedRole = endpoint === "admin" ? "ADMIN" : endpoint === "ticket" ? "TICKET_ADMIN" : endpoint === "merchant" ? "B" : endpoint === "guest" ? "C" : null;
  if (expectedRole && user.role !== expectedRole) {
    return NextResponse.json({ ok: false, error: "账号身份与所选登录端不匹配" }, { status: 403 });
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secureCookie = forwardedProto ? forwardedProto === "https" : request.nextUrl.protocol === "https:";
  const response = NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      role: user.role,
    },
  });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: createSessionToken(user.id),
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  expireSessionCookies(response);
  return response;
}
