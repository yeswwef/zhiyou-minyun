/**
 * @module-note app/b/orders/page.tsx
 * 商户端／商品订单页面：订单筛选、分页、核销、退款审批与导出。
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, KeyRound, XCircle } from "lucide-react";
import {
  formatPrice,
  orderStatusLabel,
  type MerchantOrderDto,
  type OrderStatusValue,
} from "@/features/merchant/types";

const PAGE_SIZE = 10;

const FILTERS: Array<{ value: "ALL" | OrderStatusValue; label: string }> = [
  { value: "ALL", label: "全部" },
  { value: "PENDING", label: "待支付" },
  { value: "PAID", label: "待核销" },
  { value: "VERIFIED", label: "已核销" },
  { value: "CANCELLED", label: "已取消" },
];

const RANGES: Array<{ value: "" | "today" | "7d"; label: string }> = [
  { value: "", label: "全部时间" },
  { value: "today", label: "今日" },
  { value: "7d", label: "近 7 天" },
];

const STATUS_TONE: Record<OrderStatusValue, string> = {
  PENDING: "text-earth",
  PAID: "text-brand",
  VERIFIED: "text-tea",
  CANCELLED: "text-stone-400",
};

/**
 * 渲染商户端／商品订单界面及其子组件。
 * 接口协作：/api/merchant/orders、/api/merchant/orders/verify、/api/merchant/orders/${order.id}、/api/merchant/orders/export。
 */
export default function MerchantOrdersPage() {
  const [orders, setOrders] = useState<MerchantOrderDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"ALL" | OrderStatusValue>("ALL");
  const [range, setRange] = useState<"" | "today" | "7d">("");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [code, setCode] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [verifyOk, setVerifyOk] = useState("");

  const [rejectFor, setRejectFor] = useState<MerchantOrderDto | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(() => {
    const query = new URLSearchParams();
    if (status !== "ALL") query.set("status", status);
    if (keyword.trim()) query.set("q", keyword.trim());
    if (range) query.set("range", range);
    query.set("page", String(page));
    query.set("pageSize", String(PAGE_SIZE));
    fetch(`/api/merchant/orders?${query.toString()}`)
      .then(async (response) => {
        const payload = (await response.json()) as {
          data?: MerchantOrderDto[];
          total?: number;
          error?: string;
        };
        if (!response.ok || payload.error) throw new Error(payload.error ?? "订单加载失败");
        setOrders(payload.data ?? []);
        setTotal(payload.total ?? 0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [status, keyword, range, page]);

  useEffect(load, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const exportQuery = new URLSearchParams();
  if (status !== "ALL") exportQuery.set("status", status);
  if (keyword.trim()) exportQuery.set("q", keyword.trim());
  if (range) exportQuery.set("range", range);
  const exportHref = `/api/merchant/orders/export${exportQuery.toString() ? `?${exportQuery.toString()}` : ""}`;

  /** 提交用户提供的核销码并显示核销结果。 */
  async function verify() {
    setVerifyBusy(true);
    setVerifyError("");
    setVerifyOk("");

    const response = await fetch("/api/merchant/orders/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const payload = (await response.json()) as {
      item?: MerchantOrderDto;
      error?: string;
    };
    setVerifyBusy(false);

    if (!response.ok || !payload.item) {
      setVerifyError(payload.error ?? "核销失败");
      return;
    }
    setVerifyOk(
      `核销成功：${payload.item.orderNo} · ${payload.item.product.title} · ${
        payload.item.buyer.nickname || payload.item.buyer.username
      }`,
    );
    setCode("");
    load();
  }

  /** 取消选中订单并同步列表状态。 */
  async function cancelOrder(order: MerchantOrderDto) {
    const response = await fetch(`/api/merchant/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "操作失败");
      return;
    }
    setError("");
    load();
  }

  /** 调用退款审批接口；同意直接提交，驳回先弹窗填写原因。 */
  async function sendRefundAction(order: MerchantOrderDto, action: "refund-approve" | "refund-reject", reason: string) {
    setActionBusy(true);
    const response = await fetch(`/api/merchant/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setActionBusy(false);
    if (!response.ok) {
      setError(payload.error ?? "操作失败");
      return false;
    }
    setError("");
    return true;
  }

  /** 同意退款：确认后取消订单并归还库存。 */
  async function approveRefund(order: MerchantOrderDto) {
    if (!window.confirm(`确认同意退款订单 ${order.orderNo}？同意后订单取消并归还库存。`)) return;
    const ok = await sendRefundAction(order, "refund-approve", "");
    if (ok) load();
  }

  /** 打开驳回弹窗。 */
  function openReject(order: MerchantOrderDto) {
    setRejectFor(order);
    setRejectReason("");
    setError("");
  }

  /** 提交驳回退款及原因。 */
  async function confirmReject() {
    if (!rejectFor) return;
    const ok = await sendRefundAction(rejectFor, "refund-reject", rejectReason.trim());
    if (!ok) return;
    setRejectFor(null);
    load();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">订单核销</h1>
        <p className="mt-1 text-xs text-stone-500">
          顾客到店后出示订单核销码，在下方输入即可核销（商户端不显示核销码）
        </p>
      </div>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound size={16} className="text-brand" /> 输入核销码
        </h2>
        <p className="mt-1 text-xs text-stone-500">请向顾客索取 6 位核销码后输入</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            className="input max-w-48 font-mono tracking-[0.3em]"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="6 位数字"
            inputMode="numeric"
          />
          <button className="btn" onClick={verify} disabled={verifyBusy || code.length < 6}>
            {verifyBusy ? "核销中……" : "核销"}
          </button>
        </div>
        {verifyError && <p className="mt-3 text-xs text-brand">{verifyError}</p>}
        {verifyOk && <p className="mt-3 text-xs text-tea">{verifyOk}</p>}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              onClick={() => {
                setStatus(item.value);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs transition ${
                status === item.value ? "bg-brand text-white" : "bg-white text-stone-600 hover:bg-stone-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <select
          className="input max-w-32 py-1.5 text-xs"
          value={range}
          onChange={(event) => {
            setRange(event.target.value as "" | "today" | "7d");
            setPage(1);
          }}
          aria-label="按时间筛选"
        >
          {RANGES.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
        <input
          className="input ml-auto max-w-xs"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
          placeholder="搜索订单号或商品名"
        />
        <a href={exportHref} className="btn-ghost inline-flex items-center gap-1 py-1.5 text-xs">
          <Download size={13} /> 导出 CSV
        </a>
      </div>

      {error && <p className="text-xs text-brand">{error}</p>}

      {loading ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-400">
          正在加载订单……
        </div>
      ) : orders.length ? (
        <>
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
            <table className="w-full min-w-[46rem] text-xs">
              <thead className="bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3 text-left font-normal">订单号</th>
                  <th className="px-4 py-3 text-left font-normal">商品</th>
                  <th className="px-4 py-3 text-left font-normal">买家</th>
                  <th className="px-4 py-3 text-right font-normal">数量</th>
                  <th className="px-4 py-3 text-right font-normal">金额</th>
                  <th className="px-4 py-3 text-center font-normal">状态</th>
                  <th className="px-4 py-3 text-right font-normal">操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-t border-stone-100">
                    <td className="px-4 py-3 font-mono text-[12.1px] text-stone-500">{order.orderNo}</td>
                    <td className="px-4 py-3">{order.product.title}</td>
                    <td className="px-4 py-3 text-stone-500">{order.buyer.nickname || order.buyer.username}</td>
                    <td className="px-4 py-3 text-right">
                      {order.quantity}
                      {order.product.unit ?? ""}
                    </td>
                    <td className="px-4 py-3 text-right">{formatPrice(order.amount)}</td>
                    <td className={`px-4 py-3 text-center ${STATUS_TONE[order.status]}`}>
                      {orderStatusLabel(order)}
                      {order.refundStatus === "REQUESTED" && (
                        <span className="block text-[11px] text-amber-600">
                          退款申请中{order.refundReason ? `：${order.refundReason}` : ""}
                        </span>
                      )}
                      {order.refundStatus === "REJECTED" && order.refundRejectReason && (
                        <span className="block max-w-56 text-[11px] text-stone-400">驳回原因：{order.refundRejectReason}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {order.status === "PENDING" && (
                          <button
                            className="btn-ghost inline-flex items-center gap-1 py-1 text-xs text-brand"
                            onClick={() => cancelOrder(order)}
                          >
                            <XCircle size={13} /> 取消
                          </button>
                        )}
                        {order.status === "PAID" && order.refundStatus === "REQUESTED" && (
                          <>
                            <button
                              className="btn-ghost inline-flex items-center gap-1 py-1 text-xs text-brand"
                              disabled={actionBusy}
                              onClick={() => approveRefund(order)}
                            >
                              同意退款
                            </button>
                            <button
                              className="btn-ghost inline-flex items-center gap-1 py-1 text-xs"
                              disabled={actionBusy}
                              onClick={() => openReject(order)}
                            >
                              驳回
                            </button>
                          </>
                        )}
                        {order.status === "PAID" && order.refundStatus !== "REQUESTED" && (
                          <span className="text-stone-400">待顾客出示核销码</span>
                        )}
                        {(order.status === "VERIFIED" || order.status === "CANCELLED") && (
                          <span className="text-stone-300">已结束</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>共 {total} 笔订单</span>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  className="btn-ghost py-1.5 text-xs"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  上一页
                </button>
                <span>第 {currentPage} / {totalPages} 页</span>
                <button
                  className="btn-ghost py-1.5 text-xs"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                >
                  下一页
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-400">
          暂无订单。等游客在 C 端商城下单后，这里就会出现订单。
        </div>
      )}

      {rejectFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="驳回退款申请">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold">驳回退款申请</h2>
            <p className="mt-1 text-xs text-stone-500">
              订单 {rejectFor.orderNo} · {rejectFor.product.title}
              {rejectFor.refundReason ? ` · 买家原因：${rejectFor.refundReason}` : ""}
            </p>
            <textarea
              className="mt-4 h-24 w-full resize-none rounded-lg border border-stone-200 p-3 text-sm outline-none focus:border-brand"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="驳回原因（选填），买家会在订单页看到"
              maxLength={200}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-ghost py-1.5 text-xs" onClick={() => setRejectFor(null)} disabled={actionBusy}>
                取消
              </button>
              <button className="btn py-1.5 text-xs" onClick={confirmReject} disabled={actionBusy}>
                {actionBusy ? "提交中……" : "确认驳回"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
