/**
 * @module-note app/b/page.tsx
 * 商户端根路径：进入商户工作台时统一跳到经营看板。
 */
import { redirect } from "next/navigation";

export default function MerchantIndexPage() {
  redirect("/b/dashboard");
}
