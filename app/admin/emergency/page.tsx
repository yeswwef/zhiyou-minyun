/**
 * @module-note app/admin/emergency/page.tsx
 * 平台管理中心：便民应急工单查询与处置。
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search, Siren } from "lucide-react";

type Emergency = {
  id: string;
  kind: string;
  lat: number;
  lng: number;
  accuracy: number | null;
  note: string | null;
  phone: string | null;
  status: "pending" | "handled" | "closed";
  handleNote: string | null;
  handledByName: string | null;
  createdAt: string;
  handledAt: string | null;
};

const kindLabels: Record<string, string> = { MEDICAL: "医疗求助", LOST: "走失寻人", TRAPPED: "受困救援", OTHER: "其他求助" };
const statusLabels: Record<string, string> = { pending: "待处理", handled: "已处理", closed: "已关闭" };
const filters = [["ALL", "全部"], ["pending", "待处理"], ["handled", "已处理"], ["closed", "已关闭"]] as const;

export default function AdminEmergencyPage() {
  const [items, setItems] = useState<Emergency[]>([]);
  const [stats, setStats] = useState({ pending: 0, handled: 0, closed: 0 });
  const [filter, setFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [handling, setHandling] = useState<{ item: Emergency; status: "handled" | "closed" } | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/emergency", { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.href = "/login?next=/admin/emergency";
          return;
        }
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "工单加载失败");
        setItems(payload.data ?? []);
        setStats(payload.stats ?? { pending: 0, handled: 0, closed: 0 });
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError(error instanceof Error ? error.message : "工单加载失败，请刷新重试");
      });
    return () => controller.abort();
  }, [version]);

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items
      .filter((item) => filter === "ALL" || item.status === filter)
      .filter((item) => !keyword || `${item.note ?? ""}${item.phone ?? ""}${kindLabels[item.kind] ?? item.kind}`.toLowerCase().includes(keyword))
      .sort((a, b) => (a.status === "pending" ? -1 : 1) - (b.status === "pending" ? -1 : 1));
  }, [items, filter, query]);

  /** 打开处置弹窗；关闭工单时带回已有的处置说明。 */
  function openHandle(item: Emergency, status: "handled" | "closed") {
    setHandling({ item, status });
    setNote(item.handleNote ?? "");
  }

  /** 提交处置状态与说明。 */
  async function confirmHandle() {
    if (!handling) return;
    const response = await fetch("/api/admin/emergency", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: handling.item.id, status: handling.status, note }),
    });
    const payload = await response.json();
    setMessage(payload.error ?? (handling.status === "handled" ? "工单已标记为已处理" : "工单已关闭"));
    if (response.ok) {
      setHandling(null);
      setVersion((value) => value + 1);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div><p>EMERGENCY RESPONSE</p><h1>应急工单</h1><span>集中查看游客一键求助记录，跟进处理状态并保留处置时间。</span></div>
        <div className="admin-date"><Siren size={16}/>待处理 {stats.pending} 条</div>
      </div>

      <div className="admin-mini-grid mb-5">
        <div className="admin-mini"><span>待处理</span><b>{stats.pending}<small>条</small></b></div>
        <div className="admin-mini"><span>已处理</span><b>{stats.handled}<small>条</small></b></div>
        <div className="admin-mini"><span>已关闭</span><b>{stats.closed}<small>条</small></b></div>
        <div className="admin-mini"><span>工单总量</span><b>{items.length}<small>条</small></b></div>
      </div>

      <section className="admin-panel overflow-hidden p-0">
        <div className="admin-toolbar">
          <div className="admin-tabs">
            {filters.map(([value, label]) => (
              <button key={value} className={`admin-tab ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)}>
                {label}{value !== "ALL" && <span className="ml-1 opacity-60">{stats[value as keyof typeof stats]}</span>}
              </button>
            ))}
          </div>
          <label className="admin-search"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索备注、电话或类型"/></label>
        </div>
        {loadError && (
          <p className="flex items-center justify-between border-b border-[#f0d9d3] bg-[#fbeceb] px-5 py-2 text-[11px] text-[#a3483b]">
            {loadError}
            <button type="button" onClick={() => setVersion((value) => value + 1)} className="rounded bg-[#25332f] px-2 py-1 text-white">重新加载</button>
          </p>
        )}
        {message && <p className="border-b border-[#eee5da] bg-[#fdf6f2] px-5 py-2 text-[11px] text-[#a3483b]">{message}</p>}

        <div className="overflow-x-auto">
          <table className="admin-booking-table min-w-[1120px]">
            <thead><tr><th>求助类型</th><th>位置与描述</th><th>联系电话</th><th>提交时间</th><th>状态</th><th>处置记录</th><th>处置</th></tr></thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <td><b>{kindLabels[item.kind] ?? item.kind}</b><small>精度 {item.accuracy ? `${Math.round(item.accuracy)} 米` : "未知"}</small></td>
                  <td>
                    <b>{item.note || "游客未填写补充说明"}</b>
                    <small>
                      <a className="inline-flex items-center gap-1 text-[#315f58]" href={`https://uri.amap.com/marker?position=${item.lng},${item.lat}&name=${encodeURIComponent("应急求助位置")}`} target="_blank" rel="noreferrer">
                        <MapPin size={11}/>{item.lng.toFixed(4)}, {item.lat.toFixed(4)}
                      </a>
                    </small>
                  </td>
                  <td>{item.phone ? <a className="inline-flex items-center gap-1 text-[#315f58]" href={`tel:${item.phone}`}><Phone size={11}/>{item.phone}</a> : "未留电话"}</td>
                  <td>{new Date(item.createdAt).toLocaleString("zh-CN")}</td>
                  <td><span className={`admin-booking-status ${item.status === "pending" ? "confirmed" : item.status === "handled" ? "verified" : ""}`}>{statusLabels[item.status]}</span></td>
                  <td>
                    {item.status === "pending" ? (
                      <small className="text-[10px] text-[#b3aca3]">尚未处置</small>
                    ) : (
                      <>
                        <b className="text-[11px]">{item.handleNote || "未填写处置说明"}</b>
                        <small>{item.handledByName || "管理员"}{item.handledAt ? ` · ${new Date(item.handledAt).toLocaleString("zh-CN")}` : ""}</small>
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    {item.status === "pending" && <button className="admin-action primary mr-2" onClick={() => openHandle(item, "handled")}>标记已处理</button>}
                    {item.status !== "closed" && <button className="admin-action" onClick={() => openHandle(item, "closed")}>关闭</button>}
                    {item.status === "closed" && <span className="text-[10px] text-[#9a9289]">无需操作</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <p className="admin-empty">当前没有符合条件的工单</p>}
        </div>
      </section>

      <p className="mt-4 text-[10px] leading-relaxed text-[#9a9289]">说明：本平台仅登记与跟进求助信息，不接入公安或急救调度系统；紧急情况请同时拨打 110 / 120。</p>

      {handling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="处置应急工单">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold">{handling.status === "handled" ? "标记为已处理" : "关闭工单"}</h2>
            <p className="mt-1 text-xs text-stone-500">
              {kindLabels[handling.item.kind] ?? handling.item.kind} · {handling.item.note || "游客未填写补充说明"}
            </p>
            <textarea
              className="mt-4 h-24 w-full resize-none rounded-lg border border-[#e2d8cc] bg-[#fffdfa] p-3 text-sm outline-none focus:border-[#b84434]"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="填写处置说明（如：已联系游客，引导至就近医疗点），便于后续追溯"
              maxLength={300}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setHandling(null)} className="h-9 rounded-lg border border-[#ddd2c6] bg-[#fffdfa] px-4 text-xs text-[#625c55]">取消</button>
              <button type="button" onClick={confirmHandle} className="h-9 rounded-lg bg-[#173330] px-4 text-xs font-semibold text-white">确认{handling.status === "handled" ? "已处理" : "关闭"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
