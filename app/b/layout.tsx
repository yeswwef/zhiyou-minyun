/**
 * @module-note app/b/layout.tsx
 * 商户工作台布局：服务端校验商户身份，再交给客户端外壳渲染。
 */
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { MerchantShell } from "@/components/merchant/MerchantShell";

export default async function BLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?endpoint=merchant&next=/b/dashboard");
  if (user.role !== "B") redirect("/home");
  return (
    <MerchantShell
      shopName={user.merchantName || user.nickname || user.username}
      merchantStatus={user.merchantStatus}
    >
      {children}
    </MerchantShell>
  );
}
