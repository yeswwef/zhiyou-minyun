/**
 * @module-note app/admin/tickets/page.tsx
 * 后台管理／票务项目页面。客户端组件负责状态与交互，数据经接口获取；不要在此放服务端密钥。
 */
"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Building2, CalendarDays, CalendarPlus, CirclePause, CirclePlay, MapPin, Pencil, Plus, TicketCheck, Trash2, Users } from "lucide-react";

type Venue = { id: string; name: string; type: string; address: string; contact: string | null; image: string | null; _count: { tickets: number } };
type Slot = { id: string; startAt: string; endAt: string; capacity: number; bookedCount: number; remaining: number; status: string };
type TicketItem = { id: string; title: string; summary: string; description: string | null; notice: string | null; image: string | null; status: string; venue: { name: string }; slots: Slot[] };
const input = "h-11 rounded-lg border border-[#e2d8cc] bg-[#fffdfa] px-3 text-sm outline-none transition focus:border-[#b84434] focus:ring-2 focus:ring-[#b84434]/10";
const area = "min-h-20 rounded-lg border border-[#e2d8cc] bg-[#fffdfa] p-3 text-sm outline-none focus:border-[#b84434]";
const typeLabels: Record<string, string> = { SCENIC: "景区", MUSEUM: "博物馆", PERFORMANCE: "演出场馆" };

/**
 * 渲染后台管理／票务项目界面及其子组件。
 * 接口协作：/api/admin/venues、/api/admin/tickets、/api/admin/tickets/${id}/slots、/api/admin/tickets/${item.id}。
 */
export default function AdminTicketsPage() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [editingTicketId, setEditingTicketId] = useState("");
  const [editingSlotId, setEditingSlotId] = useState("");
  const [editingCapacity, setEditingCapacity] = useState("");

  /**
   * 重新读取本页展示的数据并更新状态。
   * 接口协作：/api/admin/venues、/api/admin/tickets。
   */
  const load = useCallback(async () => {
    try {
      const [venueResponse, ticketResponse] = await Promise.all([
        fetch("/api/admin/venues"),
        fetch("/api/admin/tickets"),
      ]);
      if (venueResponse.status === 401 || ticketResponse.status === 401) {
        window.location.href = "/login?endpoint=ticket&next=/admin/tickets";
        return;
      }
      const venuePayload = await venueResponse.json();
      const ticketPayload = await ticketResponse.json();
      if (!venueResponse.ok) throw new Error(venuePayload.error ?? "场馆数据加载失败");
      if (!ticketResponse.ok) throw new Error(ticketPayload.error ?? "票务数据加载失败");
      setVenues(venuePayload.data ?? []);
      setTickets(ticketPayload.data ?? []);
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "数据加载失败，请刷新重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const totals = useMemo(() => tickets.reduce((result, ticket) => {
    result.slots += ticket.slots.length;
    result.capacity += ticket.slots.reduce((sum, slot) => sum + slot.capacity, 0);
    result.booked += ticket.slots.reduce((sum, slot) => sum + slot.bookedCount, 0);
    return result;
  }, { slots: 0, capacity: 0, booked: 0 }), [tickets]);

  /**
   * 提交场馆表单：编辑模式调用 PATCH，新建模式调用 POST。
   * 接口协作：/api/admin/venues、/api/admin/venues/${id}。
   */
  async function saveVenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const editing = editingVenue;
    const response = await fetch(editing ? `/api/admin/venues/${editing.id}` : "/api/admin/venues", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const payload = await response.json();
    setMessage(payload.error ?? (editing ? "场馆信息已更新" : "场馆已创建并加入票务体系"));
    if (response.ok) {
      form.reset();
      setEditingVenue(null);
      await load();
    }
  }

  /**
   * 提交票务项目创建表单。
   * 接口协作：/api/admin/tickets。
   * 输入：event；类型与可选项见函数签名。
   */
  async function addTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const response = await fetch("/api/admin/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const payload = await response.json();
    setMessage(payload.error ?? "票务项目已创建");
    if (response.ok) { form.reset(); await load(); }
  }

  /** 保存票务项目资料编辑。 */
  async function saveTicketInfo(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const response = await fetch(`/api/admin/tickets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const payload = await response.json();
    setMessage(payload.error ?? "票务项目已更新");
    if (response.ok) {
      setEditingTicketId("");
      await load();
    }
  }

  /**
   * 为指定票务项目新增预约时段。
   * 接口协作：/api/admin/tickets/${id}/slots。
   * 输入：event、id；类型与可选项见函数签名。
   */
  async function addSlot(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const response = await fetch(`/api/admin/tickets/${id}/slots`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const payload = await response.json();
    setMessage(payload.error ?? "预约时段已添加");
    if (response.ok) { form.reset(); await load(); }
  }

  /**
   * 切换当前条目的操作状态，并根据接口结果更新界面。
   * 接口协作：/api/admin/tickets/${item.id}。
   * 输入：item；类型与可选项见函数签名。
   */
  async function toggle(item: TicketItem) {
    const next = item.status === "OPEN" ? "PAUSED" : "OPEN";
    const response = await fetch(`/api/admin/tickets/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const payload = await response.json();
    setMessage(payload.error ?? (next === "OPEN" ? "已开放预约" : "已暂停开放"));
    if (response.ok) await load();
  }

  /** 打开或关闭单个时段。 */
  async function toggleSlot(ticketId: string, slot: Slot) {
    const next = slot.status === "CLOSED" ? "OPEN" : "CLOSED";
    const response = await fetch(`/api/admin/tickets/${ticketId}/slots/${slot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const payload = await response.json();
    setMessage(payload.error ?? (next === "OPEN" ? "时段已重新开放" : "时段已关闭，游客端不再展示"));
    if (response.ok) await load();
  }

  /** 保存时段容量调整。 */
  async function saveCapacity(ticketId: string, slot: Slot) {
    const response = await fetch(`/api/admin/tickets/${ticketId}/slots/${slot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ capacity: Number(editingCapacity) }),
    });
    const payload = await response.json();
    setMessage(payload.error ?? "时段容量已更新");
    if (response.ok) {
      setEditingSlotId("");
      await load();
    }
  }

  /** 删除没有有效预约的时段。 */
  async function removeSlot(ticketId: string, slot: Slot) {
    if (!window.confirm("确认删除该时段？删除后无法恢复。")) return;
    const response = await fetch(`/api/admin/tickets/${ticketId}/slots/${slot.id}`, { method: "DELETE" });
    const payload = await response.json();
    setMessage(payload.error ?? "时段已删除");
    if (response.ok) await load();
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div><p>VENUE &amp; TICKETING</p><h1>场馆与票务</h1><span>作为平台服务模块，统一维护场馆、票务项目、开放时段和承载容量。</span></div>
        {message && <div className="admin-date text-[#a53d31]"><TicketCheck size={16}/>{message}</div>}
      </div>

      {loadError && (
        <div className="mb-5 flex items-center justify-between rounded-lg border border-[#f0d9d3] bg-[#fbeceb] px-4 py-3 text-xs text-[#a3483b]">
          <span>{loadError}</span>
          <button type="button" onClick={() => { setLoading(true); void load(); }} className="rounded bg-[#25332f] px-3 py-1.5 text-white">重新加载</button>
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="admin-panel flex items-center gap-4 py-4"><i className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf3e9] text-[#5d7654]"><Building2 size={20}/></i><span><small className="block text-[11px] text-[#938b82]">已接入场馆</small><b className="text-xl">{venues.length}</b></span></div>
        <div className="admin-panel flex items-center gap-4 py-4"><i className="grid h-10 w-10 place-items-center rounded-xl bg-[#faece8] text-[#b84434]"><CalendarDays size={20}/></i><span><small className="block text-[11px] text-[#938b82]">开放时段</small><b className="text-xl">{totals.slots}</b></span></div>
        <div className="admin-panel flex items-center gap-4 py-4"><i className="grid h-10 w-10 place-items-center rounded-xl bg-[#e9f1ef] text-[#315f58]"><Users size={20}/></i><span><small className="block text-[11px] text-[#938b82]">预约承载</small><b className="text-xl">{totals.booked}<em className="ml-1 text-xs not-italic font-normal text-[#938b82]">/ {totals.capacity} 人</em></b></span></div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <form key={editingVenue?.id ?? "new-venue"} onSubmit={saveVenue} className="admin-panel">
          <div className="admin-panel-heading"><div><p>VENUE PROFILE</p><h2 className="flex items-center gap-2"><Building2 size={18}/>{editingVenue ? "编辑场馆" : "新建场馆"}</h2></div><span className="text-[11px] text-[#9b938a]">{editingVenue ? "修改后即时生效" : "第一步"}</span></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="admin-form-label">场馆名称<input className={input} name="name" required defaultValue={editingVenue?.name ?? ""} placeholder="如：三坊七巷历史文化街区"/></label>
            <label className="admin-form-label">场馆类型<select className={input} name="type" defaultValue={editingVenue?.type ?? "SCENIC"}><option value="SCENIC">景区</option><option value="MUSEUM">博物馆</option><option value="PERFORMANCE">演出场馆</option></select></label>
            <label className="admin-form-label sm:col-span-2">详细地址<input className={input} name="address" required defaultValue={editingVenue?.address ?? ""} placeholder="请输入场馆详细地址"/></label>
            <label className="admin-form-label">联系电话<input className={input} name="contact" defaultValue={editingVenue?.contact ?? ""} placeholder="选填"/></label>
            <label className="admin-form-label">封面图片<input className={input} name="image" defaultValue={editingVenue?.image ?? ""} placeholder="图片 URL（选填）"/></label>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className="admin-submit dark m-0">{editingVenue ? "保存场馆修改" : <><Plus size={16}/>创建场馆</>}</button>
            {editingVenue && <button type="button" onClick={() => setEditingVenue(null)} className="h-10 rounded-lg border border-[#ddd2c6] bg-[#fffdfa] px-4 text-xs text-[#625c55]">取消编辑</button>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[#eee5da] pt-4">
            {venues.map((venue) => (
              <span key={venue.id} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] ${editingVenue?.id === venue.id ? "bg-[#faece8] text-[#b84434]" : "bg-[#f4efe8] text-[#686159]"}`}>
                <MapPin size={11}/>{venue.name} · {typeLabels[venue.type]} · {venue._count.tickets} 项
                <button type="button" onClick={() => setEditingVenue(venue)} className="ml-1 inline-flex items-center gap-0.5 underline underline-offset-2" aria-label={`编辑场馆 ${venue.name}`}><Pencil size={10}/>编辑</button>
              </span>
            ))}
          </div>
        </form>

        <form onSubmit={addTicket} className="admin-panel">
          <div className="admin-panel-heading"><div><p>TICKET PROJECT</p><h2 className="flex items-center gap-2"><CalendarPlus size={18}/>新建票务项目</h2></div><span className="text-[11px] text-[#9b938a]">第二步</span></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="admin-form-label">所属场馆<select className={input} name="venueId" required><option value="">请选择场馆</option>{venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}</select></label>
            <label className="admin-form-label">初始状态<select className={input} name="status"><option value="OPEN">直接开放</option><option value="DRAFT">保存草稿</option></select></label>
            <label className="admin-form-label sm:col-span-2">项目名称<input className={input} name="title" required placeholder="如：三坊七巷名人故居联票预约"/></label>
            <label className="admin-form-label sm:col-span-2">项目摘要<textarea className={area} name="summary" required placeholder="简要说明预约内容"/></label>
            <label className="admin-form-label">项目介绍<textarea className={area} name="description" placeholder="选填"/></label>
            <label className="admin-form-label">预约须知<textarea className={area} name="notice" placeholder="选填"/></label>
          </div>
          <button disabled={!venues.length} className="admin-submit red"><Plus size={16}/>创建票务项目</button>
        </form>
      </div>

      <div className="mt-8 mb-4"><p className="text-[9.9px] font-bold tracking-[2px] text-[#b84434]">PROJECT &amp; TIME SLOT</p><h2 className="mt-1 font-serif text-2xl">票务项目与分时时段</h2></div>
      {loading && <div className="admin-panel py-12 text-center text-sm text-[#9b938a]">正在加载票务数据……</div>}
      <div className="space-y-4">
        {tickets.map((ticket) => {
          const capacity = ticket.slots.reduce((sum, slot) => sum + slot.capacity, 0);
          const booked = ticket.slots.reduce((sum, slot) => sum + slot.bookedCount, 0);
          return <article key={ticket.id} className="admin-panel overflow-hidden p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eee5da] px-5 py-5">
              <div><div className="flex items-center gap-2"><h3 className="font-serif text-lg font-semibold">{ticket.title}</h3><span className={`rounded px-2 py-1 text-[9.9px] font-semibold ${ticket.status === "OPEN" ? "bg-[#e9f3eb] text-[#4f7c5b]" : "bg-[#f6eee2] text-[#9b6e37]"}`}>{ticket.status === "OPEN" ? "开放预约" : "暂停开放"}</span></div><p className="mt-2 text-[12.1px] text-[#8e867d]">{ticket.venue.name} · {ticket.summary}</p><p className="mt-3 text-[11px] text-[#a29a91]">{ticket.slots.length} 个时段 · 已预约 {booked} / {capacity} 人</p></div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setEditingTicketId(editingTicketId === ticket.id ? "" : ticket.id)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ddd2c6] bg-[#fffdfa] px-3 text-[11px] text-[#625c55]"><Pencil size={14}/>{editingTicketId === ticket.id ? "收起编辑" : "编辑项目"}</button>
                <button type="button" onClick={() => toggle(ticket)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ddd2c6] bg-[#fffdfa] px-3 text-[11px] text-[#625c55]">{ticket.status === "OPEN" ? <><CirclePause size={15}/>暂停开放</> : <><CirclePlay size={15}/>开放预约</>}</button>
              </div>
            </div>
            {editingTicketId === ticket.id && (
              <form onSubmit={(event) => saveTicketInfo(event, ticket.id)} className="grid gap-3 border-b border-[#eee5da] bg-[#fbf8f3] px-5 py-4 sm:grid-cols-2">
                <label className="admin-form-label">项目名称<input className={input} name="title" required defaultValue={ticket.title}/></label>
                <label className="admin-form-label">封面图片<input className={input} name="image" defaultValue={ticket.image ?? ""} placeholder="图片 URL（选填）"/></label>
                <label className="admin-form-label sm:col-span-2">项目摘要<textarea className={area} name="summary" required defaultValue={ticket.summary}/></label>
                <label className="admin-form-label">项目介绍<textarea className={area} name="description" defaultValue={ticket.description ?? ""} placeholder="选填"/></label>
                <label className="admin-form-label">预约须知<textarea className={area} name="notice" defaultValue={ticket.notice ?? ""} placeholder="选填"/></label>
                <div className="flex items-center gap-2 sm:col-span-2">
                  <button className="admin-submit dark m-0 h-10">保存修改</button>
                  <button type="button" onClick={() => setEditingTicketId("")} className="h-10 rounded-lg border border-[#ddd2c6] bg-[#fffdfa] px-4 text-xs text-[#625c55]">取消</button>
                </div>
              </form>
            )}
            <div className="grid gap-3 bg-[#fbf8f3] px-5 py-4 md:grid-cols-2 xl:grid-cols-4">{ticket.slots.map((slot) => {
              const closed = slot.status === "CLOSED";
              const rate = slot.capacity ? Math.round(slot.bookedCount / slot.capacity * 100) : 0;
              return <div key={slot.id} className={`rounded-xl border p-3 ${closed ? "border-[#e2d8cc] bg-[#f4efe8] opacity-80" : "border-[#e9dfd4] bg-[#fffdfa]"}`}>
                <div className="flex items-center justify-between gap-2"><b className="text-[12.1px]">{new Date(slot.startAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</b><span className={`rounded px-1.5 py-0.5 text-[9.9px] ${closed ? "bg-[#f6eee2] text-[#9b6e37]" : "bg-[#e9f3eb] text-[#4f7c5b]"}`}>{closed ? "已关闭" : "开放"}</span></div>
                {editingSlotId === slot.id ? (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input type="number" min={Math.max(1, slot.bookedCount)} value={editingCapacity} onChange={(event) => setEditingCapacity(event.target.value)} className="h-8 w-20 rounded border border-[#e2d8cc] bg-white px-2 text-xs outline-none"/>
                    <button type="button" onClick={() => saveCapacity(ticket.id, slot)} className="text-[10px] font-semibold text-[#b84434]">保存</button>
                    <button type="button" onClick={() => setEditingSlotId("")} className="text-[10px] text-[#8e867d]">取消</button>
                  </div>
                ) : (
                  <p className="mt-2 text-[9.9px] text-[#928980]">容量 {slot.capacity} · 已约 {slot.bookedCount} · 剩余 {slot.remaining}</p>
                )}
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eee8df]"><span className="block h-full rounded-full bg-[#b84434]" style={{ width: `${Math.min(100, rate)}%` }}/></div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#f0e9de] pt-2">
                  <button type="button" onClick={() => toggleSlot(ticket.id, slot)} className="text-[10px] text-[#315f58] underline underline-offset-2">{closed ? "重新开放" : "关闭时段"}</button>
                  <button type="button" onClick={() => { setEditingSlotId(slot.id); setEditingCapacity(String(slot.capacity)); }} className="text-[10px] text-[#b84429] underline underline-offset-2">改容量</button>
                  {slot.bookedCount === 0 && <button type="button" onClick={() => removeSlot(ticket.id, slot)} className="inline-flex items-center gap-0.5 text-[10px] text-[#a3483b] underline underline-offset-2"><Trash2 size={10}/>删除</button>}
                </div>
              </div>;
            })}</div>
            <form onSubmit={(event) => addSlot(event, ticket.id)} className="flex flex-wrap items-end gap-3 border-t border-[#eee5da] px-5 py-4">
              <label className="admin-form-label">开始时间<input name="startAt" type="datetime-local" required className={`mt-1 ${input}`}/></label>
              <label className="admin-form-label">结束时间<input name="endAt" type="datetime-local" required className={`mt-1 ${input}`}/></label>
              <label className="admin-form-label">容量<input name="capacity" type="number" min="1" defaultValue="100" required className={`mt-1 w-28 ${input}`}/></label>
              <button className="admin-submit dark m-0 h-11"><Plus size={15}/>添加时段</button>
            </form>
          </article>;
        })}
        {!loading && !tickets.length && <div className="admin-panel py-16 text-center text-sm text-[#9b938a]">请先创建场馆和票务项目</div>}
      </div>
    </div>
  );
}
