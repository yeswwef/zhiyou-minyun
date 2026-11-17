"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

/**
 * 后台退出按钮：只通过 POST 触发退出，避免 Next.js 对 Link 的预取
 * 误请求 /api/auth/logout 并提前清除会话 Cookie。
 */
export function AdminLogoutButton() {
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    if (pending) return;
    setPending(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } finally {
      window.location.replace("/login");
    }
  }

  return (
    <button
      type="button"
      className="admin-logout"
      onClick={handleLogout}
      disabled={pending}
      aria-label="退出登录"
    >
      <LogOut size={15} />
      {pending ? "退出中" : "退出"}
    </button>
  );
}
