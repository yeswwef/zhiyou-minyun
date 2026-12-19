/**
 * @module-note app/admin/commerce/page.tsx
 * 平台管理中心：商户、商品与全平台订单总览。
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Store, Wallet } from "lucide-react";

type Merchant = {
  id: string; username: string; nickname: string | null; merchantName: string | null; createdAt: string;
  merchantStatus: string | null; merchantRejectReason: string | null;
  _count: { products: number; merchantOrders: number; studioWorks: number; experienceClasses: number };
};
type Product = {
  id: string; title: string; category: string; price: number; stock: number; unit: string | null; status: "PUBLISHED" | "DRAFT"; createdAt: string;
  merchant: { username: string; nickname: string | null; merchantName: string | null };
  _count: { orders: number };
};
type Order = {
  id: string; orderNo: string; status: string; quantity: number; amount: number; verifyCode: string; createdAt: string;
  refundStatus: string;
  refundReason: string | null;
  product: { title: string; unit: string | null };
  merchant: { username: string; nickname: string | null; merchantName: string | null };
  buyer: { username: string; nickname: string | null };
};
type Review = {
  id: string; rating: number; content: string; hidden: boolean; createdAt: string;
  product: { title: string };
  user: { username: string; nickname: string | null };
  merchant: { username: string; nickname: string | null; merchantName: string | null };
};
type Stats = { merchants: number; products: number; orders: number; paidOrders: number; revenue: number; pendingRefunds: number };

const categoryLabels: Record<string, string> = { HOMESTAY: "民宿", DINING: "餐饮", HANDICRAFT: "非遗手作", SOUVENIR: "伴手礼", STUDYTOUR: "研学" };
const orderLabels: Record<string, string> = { PENDING: "待支付", PAID: "已支付", VERIFIED: "已核销", CANCELLED: "已取消" };
const refundLabels: Record<string, string> = { NONE: "未申请", REQUESTED: "退款申请中", APPROVED: "已退款", REJECTED: "已驳回" };
const merchantStatusLabels: Record<string, string> = { PENDING: "待审核", APPROVED: "已通过", REJECTED: "已驳回" };
const tabs = [["merchants", "商户"], ["pending", "待审核"], ["products", "商品"], ["orders", "订单"], ["refunds", "退款/售后"], ["reviews", "商品评价"]] as const;

export default function AdminCommercePage() {
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<Stats>({ merchants: 0, products: 0, orders: 0, paidOrders: 0, revenue: 0, pendingRefunds: 0 });
  const [tab, setTab] = useState<"merchants" | "pending" | "products" | "orders" | "refunds" | "reviews">("merchants");
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/commerce", {
      signal: controller.signal,
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.replace(`/login?endpoint=admin&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        if (!response.ok) {
          setMerchants([]);
          setProducts([]);
          setOrders([]);
          setReviews([]);
          setStats({ merchants: 0, products: 0, orders: 0, paidOrders: 0, revenue: 0, pendingRefunds: 0 });
          setMessage(payload?.error ?? `加载交易数据失败（HTTP ${response.status}）`);
          return;
        }
        setMessage("");
        setMerchants(payload?.merchants ?? []);
        setProducts(payload?.products ?? []);
        setOrders(payload?.orders ?? []);
        setReviews(payload?.reviews ?? []);
        setStats(payload?.stats ?? { merchants: 0, products: 0, orders: 0, paidOrders: 0, revenue: 0, pendingRefunds: 0 });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [version]);

  const keyword = query.trim().toLowerCase();
  const visibleMerchants = useMemo(() => merchants.filter((item) => !keyword || `${item.username}${item.nickname ?? ""}${item.merchantName ?? ""}`.toLowerCase().includes(keyword)), [merchants, keyword]);
  const visibleProducts = useMemo(() => products.filter((item) => !keyword || `${item.title}${item.merchant.merchantName ?? ""}${categoryLabels[item.category] ?? ""}`.toLowerCase().includes(keyword)), [products, keyword]);
  const visibleOrders = useMemo(() => orders.filter((item) => !keyword || `${item.orderNo}${item.product.title}${item.buyer.nickname ?? ""}${item.buyer.username}${item.merchant.merchantName ?? ""}`.toLowerCase().includes(keyword)), [orders, keyword]);
  const visibleRefunds = useMemo(() => visibleOrders.filter((item) => item.refundStatus !== "NONE"), [visibleOrders]);
  const visibleReviews = useMemo(() => reviews.filter((item) => !keyword || `${item.product.title}${item.content}${item.user.nickname ?? ""}${item.user.username}${item.merchant.merchantName ?? ""}`.toLowerCase().includes(keyword)), [reviews, keyword]);
  const pendingMerchants = useMemo(() => merchants.filter((item) => item.merchantStatus === "PENDING"), [merchants]);
  const visiblePending = useMemo(() => visibleMerchants.filter((item) => item.merchantStatus === "PENDING"), [visibleMerchants]);

  async function toggleProduct(product: Product) {
    const next = product.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    setBusy(true);
    try {
      const response = await fetch("/api/admin/commerce", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, status: next }),
      });
      const payload = await response.json().catch(() => ({}));
      setMessage(payload.error ?? (next === "PUBLISHED" ? "商品已上架" : "商品已下架"));
      if (response.ok) setVersion((value) => value + 1);
    } catch {
      setMessage("网络异常，商品状态更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function toggleReview(review: Review) {
    const hide = !review.hidden;
    if (!window.confirm(hide ? "确认隐藏该商品评价？前台商品详情将不再展示。" : "确认恢复展示该商品评价？")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/commerce", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id, action: hide ? "review-hide" : "review-show" }),
      });
      const payload = await response.json().catch(() => ({}));
      setMessage(payload.error ?? (hide ? "评价已隐藏" : "评价已恢复展示"));
      if (response.ok) setVersion((value) => value + 1);
    } catch {
      setMessage("网络异常，评价状态更新失败");
    } finally {
      setBusy(false);
    }
  }

  /** 审核商户入驻：通过后商户可正常上架，驳回需说明原因。 */
  async function reviewMerchant(merchant: Merchant, approve: boolean) {
    let reason = "";
    if (approve) {
      if (!window.confirm(`确认通过「${merchant.merchantName || merchant.username}」的入驻申请？`)) return;
    } else {
      const input = window.prompt("请输入驳回原因（可留空使用默认提示）");
      if (input === null) return;
      reason = input.trim();
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/commerce", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: merchant.id, action: approve ? "merchant-approve" : "merchant-reject", reason }),
      });
      const payload = await response.json().catch(() => ({}));
      setMessage(payload.error ?? (approve ? "商户已通过审核" : "商户入驻已驳回"));
      if (response.ok) setVersion((value) => value + 1);
    } catch {
      setMessage("网络异常，商户审核操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div><p>MERCHANT &amp; COMMERCE</p><h1>商户与交易</h1><span>查看商户经营、商品上架状态与全平台订单，不介入商户线下核销。</span></div>
        <div className="admin-date"><Wallet size={16}/>成交额 ¥{Math.round(stats.revenue / 100).toLocaleString("zh-CN")}</div>
      </div>

      <div className="admin-mini-grid mb-5">
        <div className="admin-mini"><span>入驻商户</span><b>{stats.merchants}<small>家</small></b></div>
        <div className="admin-mini"><span>待审核商户</span><b>{pendingMerchants.length}<small>家</small></b></div>
        <div className="admin-mini"><span>商品总数</span><b>{stats.products}<small>件</small></b></div>
        <div className="admin-mini"><span>已支付 / 核销订单</span><b>{stats.paidOrders}<small>笔</small></b></div>
        <div className="admin-mini"><span>累计成交额</span><b>¥{Math.round(stats.revenue / 100).toLocaleString("zh-CN")}</b></div>
        <div className="admin-mini"><span>待处理退款</span><b>{stats.pendingRefunds}<small>笔</small></b></div>
      </div>

      <section className="admin-panel overflow-hidden p-0">
        <div className="admin-toolbar">
          <div className="admin-tabs">
            {tabs.map(([value, label]) => (
              <button key={value} className={`admin-tab ${tab === value ? "active" : ""}`} onClick={() => setTab(value)}>{label}</button>
            ))}
          </div>
          <label className="admin-search"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索商户、商品或订单号"/></label>
        </div>
        {message && <p className="border-b border-[#eee5da] bg-[#fdf6f2] px-5 py-2 text-[11px] text-[#a3483b]">{message}</p>}

        <div className="overflow-x-auto">
          {tab === "merchants" && (
            <table className="admin-booking-table min-w-[1000px]">
              <thead><tr><th>商户</th><th>店铺</th><th>商品</th><th>订单</th><th>作品 / 课程</th><th>入驻状态</th><th>入驻时间</th><th>操作</th></tr></thead>
              <tbody>
                {visibleMerchants.map((merchant) => (
                  <tr key={merchant.id}>
                    <td><b>{merchant.nickname || merchant.username}</b><small>@{merchant.username}</small></td>
                    <td>{merchant.merchantName || "未设置店铺名"}</td>
                    <td>{merchant._count.products} 件</td>
                    <td>{merchant._count.merchantOrders} 笔</td>
                    <td>{merchant._count.studioWorks} 件作品 · {merchant._count.experienceClasses} 门课</td>
                    <td>
                      <span className={`admin-role ${merchant.merchantStatus === "APPROVED" ? "merchant" : merchant.merchantStatus === "PENDING" ? "ticket" : "visitor"}`}>
                        {merchantStatusLabels[merchant.merchantStatus ?? ""] ?? "—"}
                      </span>
                      {merchant.merchantStatus === "REJECTED" && merchant.merchantRejectReason && (
                        <small className="block max-w-48 text-[#a3483b]">{merchant.merchantRejectReason}</small>
                      )}
                    </td>
                    <td>{new Date(merchant.createdAt).toLocaleDateString("zh-CN")}</td>
                    <td>
                      {merchant.merchantStatus === "APPROVED" ? (
                        <span className="text-[10px] text-[#9a9289]">已通过</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          <button className="admin-action" onClick={() => reviewMerchant(merchant, true)}>
                            {merchant.merchantStatus === "REJECTED" ? "重新通过" : "通过"}
                          </button>
                          {merchant.merchantStatus !== "REJECTED" && (
                            <button className="admin-action danger" onClick={() => reviewMerchant(merchant, false)}>驳回</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "pending" && (
            <table className="admin-booking-table min-w-[820px]">
              <thead><tr><th>商户</th><th>店铺</th><th>联系方式</th><th>入驻时间</th><th>操作</th></tr></thead>
              <tbody>
                {visiblePending.map((merchant) => (
                  <tr key={merchant.id}>
                    <td><b>{merchant.nickname || merchant.username}</b><small>@{merchant.username}</small></td>
                    <td>{merchant.merchantName || "未设置店铺名"}</td>
                    <td>{merchant._count.products} 件商品 · {merchant._count.experienceClasses} 门课程</td>
                    <td>{new Date(merchant.createdAt).toLocaleDateString("zh-CN")}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button className="admin-action" onClick={() => reviewMerchant(merchant, true)}>通过</button>
                        <button className="admin-action danger" onClick={() => reviewMerchant(merchant, false)}>驳回</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "products" && (
            <table className="admin-booking-table min-w-[1000px]">
              <thead><tr><th>商品</th><th>商户</th><th>分类 / 价格</th><th>库存</th><th>订单</th><th>状态</th><th>操作</th></tr></thead>
              <tbody>
                {visibleProducts.map((product) => (
                  <tr key={product.id}>
                    <td><b>{product.title}</b><small>{new Date(product.createdAt).toLocaleDateString("zh-CN")} 创建</small></td>
                    <td>{product.merchant.merchantName || product.merchant.nickname || product.merchant.username}</td>
                    <td>{categoryLabels[product.category] ?? product.category}<small>¥{(product.price / 100).toFixed(2)} / {product.unit || "份"}</small></td>
                    <td>{product.stock}</td>
                    <td>{product._count.orders} 笔</td>
                    <td><span className={`admin-role ${product.status === "PUBLISHED" ? "merchant" : "visitor"}`}>{product.status === "PUBLISHED" ? "在售" : "已下架"}</span></td>
                    <td><button className="admin-action" onClick={() => toggleProduct(product)}>{product.status === "PUBLISHED" ? "下架" : "上架"}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "orders" && (
            <table className="admin-booking-table min-w-[1050px]">
              <thead><tr><th>订单</th><th>买家 / 商户</th><th>数量 / 金额</th><th>履约方式</th><th>状态</th><th>退款/售后</th><th>下单时间</th></tr></thead>
              <tbody>
                {visibleOrders.map((order) => (
                  <tr key={order.id}>
                    <td><b>{order.product.title}</b><small>{order.orderNo}</small></td>
                    <td>{order.buyer.nickname || order.buyer.username}<small>{order.merchant.merchantName || order.merchant.username}</small></td>
                    <td>{order.quantity} {order.product.unit || "份"}<small>¥{(order.amount / 100).toFixed(2)}</small></td>
                    <td><small>顾客到店出示核销码</small></td>
                    <td><span className={`admin-booking-status ${order.refundStatus === "APPROVED" ? "cancelled" : order.status.toLowerCase()}`}>{order.refundStatus === "APPROVED" ? "已退款" : orderLabels[order.status] ?? order.status}</span></td>
                    <td>
                      <span className={`admin-booking-status ${order.refundStatus === "REQUESTED" ? "confirmed" : order.refundStatus === "APPROVED" || order.refundStatus === "REJECTED" ? "cancelled" : ""}`}>
                        {refundLabels[order.refundStatus] ?? order.refundStatus}
                      </span>
                      {order.refundReason && <small>原因：{order.refundReason}</small>}
                    </td>
                    <td>{new Date(order.createdAt).toLocaleString("zh-CN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "refunds" && (
            <table className="admin-booking-table min-w-[950px]">
              <thead><tr><th>订单 / 商品</th><th>买家 / 商户</th><th>金额</th><th>退款状态</th><th>退款原因</th><th>下单时间</th></tr></thead>
              <tbody>
                {visibleRefunds.map((order) => (
                  <tr key={order.id}>
                    <td><b>{order.product.title}</b><small>{order.orderNo}</small></td>
                    <td>{order.buyer.nickname || order.buyer.username}<small>{order.merchant.merchantName || order.merchant.username}</small></td>
                    <td>¥{(order.amount / 100).toFixed(2)}</td>
                    <td>
                      <span className={`admin-booking-status ${order.refundStatus === "REQUESTED" ? "confirmed" : "cancelled"}`}>
                        {refundLabels[order.refundStatus] ?? order.refundStatus}
                      </span>
                    </td>
                    <td><small>{order.refundReason || "—"}</small></td>
                    <td>{new Date(order.createdAt).toLocaleString("zh-CN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "reviews" && (
            <table className="admin-booking-table min-w-[1000px]">
              <thead><tr><th>商品 / 评价</th><th>用户</th><th>评分</th><th>内容</th><th>状态</th><th>操作</th></tr></thead>
              <tbody>
                {visibleReviews.map((review) => (
                  <tr key={review.id}>
                    <td><b>{review.product.title}</b><small>{review.merchant.merchantName || review.merchant.username}</small></td>
                    <td>{review.user.nickname || review.user.username}<small>{new Date(review.createdAt).toLocaleDateString("zh-CN")}</small></td>
                    <td><b>{review.rating} 星</b></td>
                    <td><small>{review.content}</small></td>
                    <td><span className={`admin-role ${review.hidden ? "admin" : "merchant"}`}>{review.hidden ? "已隐藏" : "展示中"}</span></td>
                    <td>
                      <button disabled={busy} className={`admin-action ${review.hidden ? "" : "danger"}`} onClick={() => toggleReview(review)}>
                        {review.hidden ? "恢复展示" : "隐藏评价"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!((tab === "merchants" && visibleMerchants.length) || (tab === "pending" && visiblePending.length) || (tab === "products" && visibleProducts.length) || (tab === "orders" && visibleOrders.length) || (tab === "refunds" && visibleRefunds.length) || (tab === "reviews" && visibleReviews.length)) && <p className="admin-empty">{tab === "pending" ? "暂无待审核商户" : "没有符合条件的记录"}</p>}
        </div>
      </section>

      <p className="mt-4 flex items-center gap-1.5 text-[10px] text-[#9a9289]"><Store size={12}/>订单核销仍由商户在商户端按顾客出示的核销码完成，平台仅做交易与履约监督。</p>
    </div>
  );
}
