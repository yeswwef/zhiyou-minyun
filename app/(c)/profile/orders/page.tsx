/**
 * @module-note app/(c)/profile/orders/page.tsx
 * 游客端／用户中心／商品订单页面。客户端组件负责状态与交互，数据经接口获取；不要在此放服务端密钥。
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { REFUND_STATUS_LABELS, formatPrice, orderStatusLabel, type OrderDto } from "@/features/merchant/types";

const STATUS_TONE: Record<OrderDto["status"], string> = {
  PENDING: "text-earth",
  PAID: "text-brand",
  VERIFIED: "text-tea",
  CANCELLED: "text-stone-400",
};

/**
 * 渲染游客端／用户中心／商品订单界面及其子组件。
 * 接口协作：/api/orders、/api/orders/${order.id}。
 */
export default function MyOrdersPage() {
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(true);
  const [reviewFor, setReviewFor] = useState<OrderDto | null>(null);
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [refundFor, setRefundFor] = useState<OrderDto | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  /**
   * 重新读取本页展示的数据并更新状态。
   * 接口协作：/api/orders。
   */
  function load() {
    fetch("/api/orders")
      .then((response) => response.json())
      .then((payload: { data?: OrderDto[]; loggedIn?: boolean }) => {
        setOrders(payload.data ?? []);
        setLoggedIn(payload.loggedIn !== false);
      })
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  /**
   * 向订单接口提交支付模拟或取消动作并刷新列表。
   * 接口协作：/api/orders/${order.id}。
   * 输入：order、action；类型与可选项见函数签名。
   */
  async function act(order: OrderDto, action: "pay" | "cancel") {
    await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    load();
  }

  /** 打开退款申请弹窗（退款原因选填）。 */
  function openRefund(order: OrderDto) {
    setRefundFor(order);
    setRefundReason("");
    setMessage("");
  }

  /** 提交退款申请：原因可留空，提交后等待商户处理。 */
  async function submitRefund() {
    if (!refundFor) return;
    setBusy(true);
    const response = await fetch(`/api/orders/${refundFor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "refund", reason: refundReason.trim() }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(payload.error ?? "申请退款失败");
      return;
    }
    setMessage("退款申请已提交，等待商户处理");
    setRefundFor(null);
    setRefundReason("");
    load();
  }

  /** 提交订单评价：1-5 星 + 文字。 */
  async function submitReview() {
    if (!reviewFor) return;
    setBusy(true);
    const response = await fetch(`/api/orders/${reviewFor.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating, content }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(payload.error ?? "评价失败");
      return;
    }
    setMessage("评价已提交，感谢你的反馈");
    setReviewFor(null);
    setContent("");
    setRating(5);
    load();
  }

  return (
    <>
      <div className="profile-page-head">
        <div>
          <h1>我的订单</h1>
          <p>文旅商城的订单都在这里，到店出示核销码即可。</p>
        </div>
        <Link href="/shop" className="profile-head-link">
          去商城逛逛
        </Link>
      </div>

      <div className="profile-page-body">
        {message && (
          <p className="mb-3 rounded border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">{message}</p>
        )}
        {loading ? (
          <div className="profile-empty">正在加载订单……</div>
        ) : !loggedIn ? (
          <div className="profile-empty">
            请先 <Link href="/login">登录</Link> 后查看订单。
          </div>
        ) : orders.length ? (
          <div className="grid gap-3">
            {orders.map((order) => (
              <article
                key={order.id}
                className="flex flex-wrap items-center gap-4 border border-stone-200 bg-white p-4"
              >
                <div
                  className="h-16 w-16 shrink-0 bg-stone-100 bg-cover bg-center"
                  style={{
                    backgroundImage: `url('${order.product.image || "/images/sanfangqixiang.jpg"}')`,
                  }}
                />
                <div className="min-w-48 flex-1">
                  <p className="text-sm font-medium">{order.product.title}</p>
                  <p className="mt-1 font-mono text-[12.1px] text-stone-400">
                    {order.orderNo}
                  </p>
                </div>
                <div className="text-xs text-stone-500">
                  {order.quantity}
                  {order.product.unit ?? ""} · {formatPrice(order.amount)}
                </div>
                <div className={`text-xs ${STATUS_TONE[order.status]}`}>
                  {orderStatusLabel(order)}
                  {order.refundStatus !== "NONE" && order.refundStatus !== "APPROVED" && (
                    <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700">
                      {REFUND_STATUS_LABELS[order.refundStatus]}
                    </span>
                  )}
                </div>
                {order.refundStatus === "REJECTED" && order.refundRejectReason && (
                  <p className="w-full text-[11px] text-stone-500">退款驳回原因：{order.refundRejectReason}</p>
                )}
                {order.status === "PAID" && (
                  <div className="rounded bg-brand-soft px-2 py-1 text-xs text-brand">
                    核销码 <span className="font-mono">{order.verifyCode}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  {order.status === "PENDING" && (
                    <>
                      <button className="btn py-1.5 text-xs" onClick={() => act(order, "pay")}>
                        模拟支付
                      </button>
                      <button
                        className="btn-ghost py-1.5 text-xs"
                        onClick={() => act(order, "cancel")}
                      >
                        取消
                      </button>
                    </>
                  )}
                  {order.status === "PAID" && (order.refundStatus === "NONE" || order.refundStatus === "REJECTED") && (
                    <button className="btn-ghost py-1.5 text-xs" onClick={() => openRefund(order)}>
                      {order.refundStatus === "REJECTED" ? "重新申请退款" : "申请退款"}
                    </button>
                  )}
                  {(order.status === "PAID" || order.status === "VERIFIED") && !order.review && (
                    <button
                      className="btn-ghost py-1.5 text-xs"
                      onClick={() => { setReviewFor(order); setRating(5); setContent(""); setMessage(""); }}
                    >
                      评价
                    </button>
                  )}
                </div>
                {order.review && (
                  <div className="w-full rounded bg-stone-50 px-3 py-2 text-xs text-stone-600">
                    <span className="text-amber-500">
                      {"★".repeat(order.review.rating)}
                      <span className="text-stone-300">{"☆".repeat(5 - order.review.rating)}</span>
                    </span>
                    <span className="ml-2">{order.review.content}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="profile-empty">还没有订单，去商城看看有什么喜欢的吧。</div>
        )}
      </div>

      {refundFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold">申请退款</h2>
            <p className="mt-1 text-xs text-stone-500">
              订单「{refundFor.product.title}」· {formatPrice(refundFor.amount)}。商户同意后退款并取消订单。
            </p>
            {refundFor.refundStatus === "REJECTED" && refundFor.refundRejectReason && (
              <p className="mt-2 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">上次驳回原因：{refundFor.refundRejectReason}</p>
            )}
            <label className="mt-4 block text-xs text-stone-500">
              退款原因（选填）
              <textarea
                className="mt-1 h-24 w-full resize-none rounded-lg border border-stone-200 p-3 text-sm text-stone-700 outline-none focus:border-brand"
                value={refundReason}
                onChange={(event) => setRefundReason(event.target.value)}
                placeholder="例如：行程变更、重复下单、暂时不需要了……"
                maxLength={200}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-ghost py-1.5 text-xs" onClick={() => setRefundFor(null)} disabled={busy}>
                取消
              </button>
              <button className="btn py-1.5 text-xs" onClick={submitRefund} disabled={busy}>
                {busy ? "提交中……" : "确认申请退款"}
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold">评价「{reviewFor.product.title}」</h2>
            <p className="mt-1 text-xs text-stone-500">你的评价会展示在商品详情页，帮助其他游客。</p>
            <div className="mt-4 flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} 星`}
                  onClick={() => setRating(value)}
                  className={`text-2xl leading-none ${value <= rating ? "text-amber-500" : "text-stone-300"}`}
                >
                  ★
                </button>
              ))}
              <span className="ml-2 text-xs text-stone-500">{rating} 星</span>
            </div>
            <textarea
              className="mt-4 h-24 w-full resize-none rounded-lg border border-stone-200 p-3 text-sm outline-none focus:border-brand"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="说说这次购买体验……"
              maxLength={500}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-ghost py-1.5 text-xs" onClick={() => setReviewFor(null)} disabled={busy}>
                取消
              </button>
              <button className="btn py-1.5 text-xs" onClick={submitReview} disabled={busy || content.trim().length < 2}>
                {busy ? "提交中……" : "提交评价"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
