/**
 * @module-note app/api/auth/logout/route.ts
 * 身份认证／退出登录接口。HTTP请求进入具名方法后执行校验与业务处理，再以响应返回；权限、错误码和数据范围以各分支为准。
 */
import { NextResponse } from "next/server";
import { SESSION_COOKIE_LEGACY_NAMES, SESSION_COOKIE_NAME } from "@/lib/auth";

/** 清除当前会话名称与所有历史名称，覆盖 `/` 和 `/admin` 两种 Path。 */
function clearSessionCookies(response: NextResponse) {
  const names = [SESSION_COOKIE_NAME, ...SESSION_COOKIE_LEGACY_NAMES];
  for (const name of names) {
    for (const path of ["/", "/admin"]) {
      response.headers.append(
        "Set-Cookie",
        `${name}=; Path=${path}; Max-Age=0; HttpOnly; SameSite=Lax`,
      );
    }
  }
}

/**
 * 提交退出登录请求：只允许 POST，避免 Link 预取/爬虫误触发退出。
 */
export async function POST() {
  const response = NextResponse.json({ ok: true });
  clearSessionCookies(response);
  return response;
}

/**
 * 兼容旧的 GET 入口，但绝不在 GET 上清 Cookie。
 * Next.js 预取会带 _rsc 查询或 RSC 请求头，这里直接 204；
 * 其他 GET 返回 405，避免普通链接/爬虫把用户登出。
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const isPrefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("rsc") === "1" ||
    url.searchParams.has("_rsc");
  if (isPrefetch) {
    return new NextResponse(null, { status: 204 });
  }
  return NextResponse.json(
    { error: "退出登录请使用 POST" },
    { status: 405, headers: { Allow: "POST" } },
  );
}
