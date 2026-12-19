/**
 * @module-note app/admin/content/page.tsx
 * 平台管理中心：社区内容审核、评论处置与文旅资源推荐/上下线管理。
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Search, Sparkles, Star, X } from "lucide-react";

type Post = {
  id: string;
  title: string;
  content: string;
  type: "CHECKIN" | "REVIEW";
  status: "PUBLISHED" | "HIDDEN";
  rating: number | null;
  createdAt: string;
  user: { username: string; nickname: string | null; role: string };
  resource: { title: string; slug: string };
  _count: { likes: number; comments: number; favorites: number };
};
type PostDetail = Post & {
  images: { id: string; imageUrl: string; sortOrder: number }[];
  comments: { id: string; content: string; createdAt: string; user: { username: string; nickname: string | null } }[];
};
type Resource = {
  id: string;
  slug: string;
  title: string;
  type: "SCENIC" | "FOOD" | "ICH";
  district: string | null;
  summary: string;
  recommendationWeight: number;
  visible: boolean;
  tags: { tag: { name: string } }[];
  _count: { favorites: number; resourceViews: number; communityPosts: number };
};
type Stats = { posts: number; hidden: number; resources: number; featured: number; offline: number };

const typeLabels = { SCENIC: "景点", ICH: "非遗", FOOD: "美食" } as const;
const filters = [["posts", "社区内容"], ["resources", "文旅资源"]] as const;

export default function AdminContentPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [stats, setStats] = useState<Stats>({ posts: 0, hidden: 0, resources: 0, featured: 0, offline: 0 });
  const [tab, setTab] = useState<"posts" | "resources">("posts");
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/content", {
      signal: controller.signal,
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.href = "/login?endpoint=admin&next=/admin/content";
          return;
        }
        if (!response.ok || !payload?.ok) {
          setLoadError(payload?.error ?? `内容加载失败（${response.status}）`);
          return;
        }
        setLoadError("");
        setPosts(payload.posts ?? []);
        setResources(payload.resources ?? []);
        setStats(payload.stats ?? { posts: 0, hidden: 0, resources: 0, featured: 0, offline: 0 });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError("网络异常，内容加载失败，请刷新重试");
      });
    return () => controller.abort();
  }, [version]);

  const visiblePosts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return posts;
    return posts.filter((post) => `${post.title}${post.content}${post.user.nickname ?? ""}${post.user.username}${post.resource.title}`.toLowerCase().includes(keyword));
  }, [posts, query]);

  const visibleResources = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return resources;
    return resources.filter((resource) => `${resource.title}${resource.summary}${resource.district ?? ""}`.toLowerCase().includes(keyword));
  }, [resources, query]);

  async function act(kind: "post" | "resource", id: string, action: string, success: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, action }),
      });
      const payload = await response.json().catch(() => null);
      setMessage(payload?.error ?? success);
      if (response.ok) setVersion((value) => value + 1);
    } catch {
      setMessage("网络异常，操作未完成，请重试");
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(post: Post) {
    setDetailLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/content/posts/${post.id}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setMessage(payload?.error ?? "内容详情加载失败");
        return;
      }
      setDetail(payload.data);
    } catch {
      setMessage("网络异常，内容详情加载失败");
    } finally {
      setDetailLoading(false);
    }
  }

  async function deleteComment(commentId: string) {
    if (!detail) return;
    if (!window.confirm("确认删除这条评论？删除后不可恢复。")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/content/comments/${commentId}`, { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(payload?.error ?? "删除评论失败");
        return;
      }
      setMessage("评论已删除");
      const refreshed = await fetch(`/api/admin/content/posts/${detail.id}`);
      const refreshedPayload = await refreshed.json().catch(() => null);
      if (refreshed.ok && refreshedPayload?.ok) setDetail(refreshedPayload.data);
      setVersion((value) => value + 1);
    } catch {
      setMessage("网络异常，删除评论失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div><p>CONTENT GOVERNANCE</p><h1>内容治理</h1><span>审核社区打卡与评价、处置评论，维护首页推荐位与文旅资源上下线。</span></div>
        <div className="admin-date"><Sparkles size={16}/>推荐位与上下线实时生效</div>
      </div>

      <div className="admin-mini-grid mb-5">
        <div className="admin-mini"><span>社区内容</span><b>{stats.posts}<small>篇</small></b></div>
        <div className="admin-mini"><span>已隐藏</span><b>{stats.hidden}<small>篇</small></b></div>
        <div className="admin-mini"><span>文旅资源</span><b>{stats.resources}<small>条</small></b></div>
        <div className="admin-mini"><span>已下线资源</span><b>{stats.offline}<small>条</small></b></div>
        <div className="admin-mini"><span>首页推荐</span><b>{stats.featured}<small>条</small></b></div>
      </div>

      <section className="admin-panel overflow-hidden p-0">
        <div className="admin-toolbar">
          <div className="admin-tabs">
            {filters.map(([value, label]) => <button key={value} className={`admin-tab ${tab === value ? "active" : ""}`} onClick={() => setTab(value)}>{label}</button>)}
          </div>
          <label className="admin-search"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tab === "posts" ? "搜索标题、正文或作者" : "搜索资源名称、地区或摘要"}/></label>
        </div>
        {message && <p className="border-b border-[#eee5da] bg-[#fdf6f2] px-5 py-2 text-[11px] text-[#a3483b]">{message}</p>}
        {loadError && <p className="border-b border-[#f0d9d3] bg-[#fbeceb] px-5 py-2 text-[11px] text-[#a3483b]">{loadError}</p>}

        <div className="overflow-x-auto">
          {tab === "posts" ? (
            <table className="admin-booking-table min-w-[1000px]">
              <thead><tr><th>社区内容</th><th>作者 / 关联资源</th><th>类型</th><th>互动</th><th>状态</th><th>操作</th></tr></thead>
              <tbody>
                {visiblePosts.map((post) => (
                  <tr key={post.id}>
                    <td><b>{post.title}</b><small>{post.content.slice(0, 48)}{post.content.length > 48 ? "…" : ""}</small></td>
                    <td><b>{post.user.nickname || post.user.username}</b><small>{post.resource.title}</small></td>
                    <td>{post.type === "CHECKIN" ? "打卡" : `评价${post.rating ? ` · ${post.rating} 星` : ""}`}</td>
                    <td><b>{post._count.likes} 赞 · {post._count.comments} 评</b><small>收藏 {post._count.favorites}</small></td>
                    <td><span className={`admin-role ${post.status === "PUBLISHED" ? "merchant" : "admin"}`}>{post.status === "PUBLISHED" ? "展示中" : "已隐藏"}</span></td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button className="admin-action" disabled={detailLoading} onClick={() => openDetail(post)}><Eye size={12}/>查看</button>
                        {post.status === "PUBLISHED" ? (
                          <button disabled={busy} className="admin-action danger" onClick={() => act("post", post.id, "hide", "内容已隐藏，前台不再展示", "确认隐藏该社区内容？前台将立即不可见。")}><EyeOff size={12}/>隐藏</button>
                        ) : (
                          <button disabled={busy} className="admin-action" onClick={() => act("post", post.id, "publish", "内容已恢复展示", "确认恢复展示该社区内容？")}><Eye size={12}/>恢复</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="admin-booking-table min-w-[1050px]">
              <thead><tr><th>文旅资源</th><th>分类 / 地区</th><th>标签</th><th>数据</th><th>展示状态</th><th>操作</th></tr></thead>
              <tbody>
                {visibleResources.map((resource) => (
                  <tr key={resource.id}>
                    <td><b>{resource.title}</b><small>{resource.summary.slice(0, 52)}{resource.summary.length > 52 ? "…" : ""}</small></td>
                    <td>{typeLabels[resource.type]}<small>{resource.district || "福州市"}</small></td>
                    <td>{resource.tags.slice(0, 3).map((item) => item.tag.name).join(" · ") || "—"}</td>
                    <td><b>{resource._count.favorites} 收藏 · {resource._count.resourceViews} 浏览</b><small>关联内容 {resource._count.communityPosts} 篇</small></td>
                    <td>
                      <span className={`admin-role ${resource.visible ? (resource.recommendationWeight > 0 ? "merchant" : "visitor") : "admin"}`}>
                        {!resource.visible ? "已下线" : resource.recommendationWeight > 0 ? "推荐中" : "普通"}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {resource.visible && (resource.recommendationWeight > 0 ? (
                          <button disabled={busy} className="admin-action" onClick={() => act("resource", resource.id, "unfeature", "已取消首页推荐")}><Star size={12}/>取消推荐</button>
                        ) : (
                          <button disabled={busy} className="admin-action primary" onClick={() => act("resource", resource.id, "feature", "已加入首页推荐")}><Star size={12}/>推荐</button>
                        ))}
                        {resource.visible ? (
                          <button disabled={busy} className="admin-action danger" onClick={() => act("resource", resource.id, "hide", "资源已下线，前台不再展示", "确认下线该文旅资源？前台列表、详情与首页都将不再展示。")}>下线</button>
                        ) : (
                          <button disabled={busy} className="admin-action" onClick={() => act("resource", resource.id, "show", "资源已重新上线", "确认重新上线该文旅资源？")}>上线</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!((tab === "posts" && visiblePosts.length) || (tab === "resources" && visibleResources.length)) && <p className="admin-empty">{loadError ? "数据未加载成功" : "没有符合条件的内容"}</p>}
        </div>
      </section>

      <p className="mt-4 text-[10px] leading-relaxed text-[#9a9289]">说明：隐藏内容不会删除数据，恢复后互动记录仍在；下线资源会同步从首页、资源列表与详情页隐藏，重新上线后恢复展示；首页推荐位按推荐权重排序，权重 100 为推荐、0 为普通。</p>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setDetail(null)}>
          <div className="max-h-[86vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#fffdfa] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-[#eee5da] pb-4">
              <div>
                <p className="text-[10px] font-bold tracking-[2px] text-[#b84434]">CONTENT DETAIL</p>
                <h2 className="mt-1 font-serif text-xl">{detail.title}</h2>
                <p className="mt-1 text-[11px] text-[#8e867d]">
                  {detail.user.nickname || detail.user.username} · {detail.resource.title} · {new Date(detail.createdAt).toLocaleString("zh-CN")}
                  · {detail.type === "CHECKIN" ? "打卡" : `评价${detail.rating ? ` ${detail.rating} 星` : ""}`} · {detail.status === "PUBLISHED" ? "展示中" : "已隐藏"}
                </p>
              </div>
              <button className="admin-action" onClick={() => setDetail(null)} aria-label="关闭"><X size={14}/></button>
            </div>
            <div className="mt-4 whitespace-pre-wrap text-[12px] leading-relaxed text-[#4f4a45]">{detail.content}</div>
            {detail.images.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {detail.images.map((image) => <img key={image.id} src={image.imageUrl} alt="帖子图片" className="h-32 w-full rounded-lg object-cover" />)}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-[#8e867d]">
              <span>{detail._count.likes} 赞 · {detail._count.comments} 评 · {detail._count.favorites} 收藏</span>
              <a className="text-[#315f58] underline" href={`/community/${detail.id}`} target="_blank" rel="noreferrer">查看前台页面</a>
            </div>
            <div className="mt-5 border-t border-[#eee5da] pt-4">
              <h3 className="text-[12px] font-bold text-[#2f3935]">评论管理（最近 {detail.comments.length} 条）</h3>
              <div className="mt-3 grid gap-2">
                {detail.comments.map((comment) => (
                  <div key={comment.id} className="flex items-start justify-between gap-3 rounded-lg border border-[#eee5da] bg-[#fffdfa] px-3 py-2">
                    <div>
                      <b className="text-[11px]">{comment.user.nickname || comment.user.username}</b>
                      <small className="ml-2 text-[9.5px] text-[#a49a90]">{new Date(comment.createdAt).toLocaleString("zh-CN")}</small>
                      <p className="mt-1 text-[11px] text-[#4f4a45]">{comment.content}</p>
                    </div>
                    <button disabled={busy} className="admin-action danger shrink-0" onClick={() => deleteComment(comment.id)}>删除</button>
                  </div>
                ))}
                {!detail.comments.length && <p className="text-[11px] text-[#9a9289]">暂无评论</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
