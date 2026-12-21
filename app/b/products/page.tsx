/**
 * @module-note app/b/products/page.tsx
 * 商户端／商品页面。客户端组件负责状态与交互，数据经接口获取；不要在此放服务端密钥。
 */
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import {
  PRODUCT_CATEGORIES,
  formatPrice,
  productCategoryLabel,
  type ProductDto,
} from "@/features/merchant/types";

const PAGE_SIZE = 9;

type FormState = {
  id: string | null;
  category: string;
  title: string;
  summary: string;
  description: string;
  price: string;
  stock: string;
  unit: string;
  image: string;
  location: string;
  status: "DRAFT" | "PUBLISHED";
};

const EMPTY_FORM: FormState = {
  id: null,
  category: "SOUVENIR",
  title: "",
  summary: "",
  description: "",
  price: "",
  stock: "100",
  unit: "份",
  image: "",
  location: "",
  status: "PUBLISHED",
};

/**
 * 渲染商户端／商品界面及其子组件。
 * 接口协作：/api/merchant/products、/api/merchant/products/${form.id}、/api/merchant/products/${product.id}、/api/merchant/upload。
 */
export default function MerchantProductsPage() {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/merchant/products")
      .then((response) => response.json())
      .then((payload: { data?: ProductDto[]; error?: string }) => {
        if (payload.error) throw new Error(payload.error);
        setProducts(payload.data ?? []);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(load, [load]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return products;
    return products.filter((product) =>
      `${product.title}${product.summary}${productCategoryLabel(product.category)}`.toLowerCase().includes(keyword),
    );
  }, [products, query]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedIds = Object.keys(selected).filter((id) => selected[id]);
  const allPageSelected = visible.length > 0 && visible.every((product) => selected[product.id]);

  /** 清空编辑数据并打开新建商品表单。 */
  function startCreate() {
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError("");
    setMessage("");
  }

  /** 将选中商品填入编辑表单。 */
  function startEdit(product: ProductDto) {
    setForm({
      id: product.id,
      category: product.category,
      title: product.title,
      summary: product.summary,
      description: product.description,
      price: (product.price / 100).toString(),
      stock: String(product.stock),
      unit: product.unit ?? "",
      image: product.image ?? "",
      location: product.location ?? "",
      status: product.status,
    });
    setShowForm(true);
    setError("");
    setMessage("");
  }

  /** 上传封面图片并回填图片地址。 */
  async function uploadImage(file: File) {
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/merchant/upload", { method: "POST", body: formData });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) throw new Error(payload.error ?? "图片上传失败");
      setForm((current) => ({ ...current, image: payload.url as string }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "图片上传失败");
    } finally {
      setUploading(false);
    }
  }

  /** 提交商品表单：校验价格与库存后新建或更新。 */
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!form.title.trim()) {
      setError("请填写商品名称");
      return;
    }
    if (!form.summary.trim()) {
      setError("请填写一句话简介");
      return;
    }
    const priceValue = Number(form.price);
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setError("价格必须是不小于 0 的数字");
      return;
    }
    const stockValue = Number(form.stock);
    if (!Number.isFinite(stockValue) || stockValue < 0) {
      setError("库存必须是不小于 0 的整数");
      return;
    }

    setBusy(true);
    const body = {
      category: form.category,
      title: form.title,
      summary: form.summary,
      description: form.description,
      price: priceValue,
      stock: stockValue,
      unit: form.unit,
      image: form.image,
      location: form.location,
      status: form.status,
    };

    const response = await fetch(
      form.id ? `/api/merchant/products/${form.id}` : "/api/merchant/products",
      {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    const payload = (await response.json()) as { error?: string };
    setBusy(false);

    if (response.ok) {
      setMessage(form.id ? "商品已更新" : "商品已上架");
      setShowForm(false);
      setForm(EMPTY_FORM);
      load();
    } else {
      setError(payload.error ?? "保存失败");
    }
  }

  /** 切换商品上架或下架状态，并提示接口结果。 */
  async function setStatus(product: ProductDto, next: "DRAFT" | "PUBLISHED") {
    setError("");
    setMessage("");
    const response = await fetch(`/api/merchant/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "操作失败，请稍后重试");
      return;
    }
    setMessage(next === "PUBLISHED" ? "商品已上架" : "商品已下架");
    load();
  }

  /** 批量上架或下架已勾选的商品。 */
  async function bulkStatus(next: "DRAFT" | "PUBLISHED") {
    if (!selectedIds.length) return;
    if (!window.confirm(`确认将选中的 ${selectedIds.length} 件商品${next === "PUBLISHED" ? "批量上架" : "批量下架"}？`)) return;
    setBulkBusy(true);
    setError("");
    setMessage("");
    let ok = 0;
    let failed = 0;
    for (const id of selectedIds) {
      const response = await fetch(`/api/merchant/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (response.ok) ok += 1;
      else failed += 1;
    }
    setBulkBusy(false);
    setSelected({});
    setMessage(`已${next === "PUBLISHED" ? "上架" : "下架"} ${ok} 件${failed ? `，${failed} 件失败` : ""}`);
    load();
  }

  /** 删除商品前二次确认，并提示接口结果（已有订单的商品不允许删除）。 */
  async function remove(product: ProductDto) {
    const tip = product.orderCount > 0 ? "该商品已有订单，删除会被拒绝，建议改为下架。" : "删除后不可恢复。";
    if (!window.confirm(`确认删除商品「${product.title}」？${tip}`)) return;
    setError("");
    setMessage("");
    const response = await fetch(`/api/merchant/products/${product.id}`, { method: "DELETE" });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "删除失败");
      return;
    }
    setMessage("商品已删除");
    load();
  }

  /** 切换整页勾选。 */
  function togglePageSelection() {
    setSelected((values) => {
      const next = { ...values };
      visible.forEach((product) => {
        next[product.id] = !allPageSelected;
      });
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold">商品管理</h1>
          <p className="mt-1 text-xs text-stone-500">
            支持民宿、餐饮、非遗手作、伴手礼、研学体验等上架；上架后 C 端商城即可见
          </p>
        </div>
        <button className="btn inline-flex items-center gap-2" onClick={startCreate}>
          <Plus size={16} /> 新增商品
        </button>
      </div>

      {message && <p className="text-xs text-tea">{message}</p>}
      {error && <p className="text-xs text-brand">{error}</p>}

      {showForm && (
        <form onSubmit={submit} className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 md:grid-cols-2">
          <h2 className="md:col-span-2 text-sm font-semibold">{form.id ? "编辑商品" : "新增商品"}</h2>

          <label>
            <span className="mb-1 block text-xs text-stone-500">商品类别</span>
            <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {PRODUCT_CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs text-stone-500">商品名称</span>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="如：三坊七巷手作茉莉花茶礼盒" />
          </label>

          <label className="md:col-span-2">
            <span className="mb-1 block text-xs text-stone-500">一句话简介</span>
            <input className="input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="显示在商品卡片上的简介" />
          </label>

          <label className="md:col-span-2">
            <span className="mb-1 block text-xs text-stone-500">详细描述（可选）</span>
            <textarea className="input min-h-20" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>

          <label>
            <span className="mb-1 block text-xs text-stone-500">价格（元）</span>
            <input className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" placeholder="68" />
          </label>

          <label>
            <span className="mb-1 block text-xs text-stone-500">库存</span>
            <input className="input" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} inputMode="numeric" />
          </label>

          <label>
            <span className="mb-1 block text-xs text-stone-500">单位（可选）</span>
            <input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="份 / 晚 / 人" />
          </label>

          <label>
            <span className="mb-1 block text-xs text-stone-500">地点（可选）</span>
            <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="福州市鼓楼区" />
          </label>

          <div className="md:col-span-2">
            <span className="mb-1 block text-xs text-stone-500">封面图（可选）</span>
            <input className="input" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="/images/molihua.jpg 或点击右侧上传" />
            <div className="mt-2 flex items-center gap-2 text-xs">
              <label className="btn-ghost inline-flex cursor-pointer items-center gap-1 px-3 py-1.5 text-xs">
                <Upload size={13} />{uploading ? "上传中……" : "上传图片"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <span className="text-stone-400">支持 JPG/PNG/WebP，单张不超过 5MB</span>
            </div>
          </div>

          <label>
            <span className="mb-1 block text-xs text-stone-500">上架状态</span>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "DRAFT" | "PUBLISHED" })}>
              <option value="PUBLISHED">上架（C 端可见）</option>
              <option value="DRAFT">草稿（不下发）</option>
            </select>
          </label>

          <div className="flex items-end gap-2 md:col-span-2">
            <button className="btn" type="submit" disabled={busy || uploading}>
              {busy ? "保存中……" : form.id ? "保存修改" : "确认上架"}
            </button>
            <button
              className="btn-ghost"
              type="button"
              onClick={() => {
                setShowForm(false);
                setForm(EMPTY_FORM);
              }}
            >
              取消
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input max-w-xs"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="搜索商品名称、简介或类别"
        />
        <button className="btn-ghost py-1.5 text-xs" onClick={togglePageSelection} disabled={!visible.length}>
          {allPageSelected ? "取消全选本页" : "全选本页"}
        </button>
        <button className="btn-ghost py-1.5 text-xs" onClick={() => bulkStatus("PUBLISHED")} disabled={bulkBusy || !selectedIds.length}>
          批量上架
        </button>
        <button className="btn-ghost py-1.5 text-xs" onClick={() => bulkStatus("DRAFT")} disabled={bulkBusy || !selectedIds.length}>
          批量下架
        </button>
        <span className="ml-auto text-xs text-stone-400">
          共 {filtered.length} 件{selectedIds.length ? ` · 已选 ${selectedIds.length} 件` : ""}
        </span>
      </div>

      {visible.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((product) => (
            <article key={product.id} className="relative flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white">
              <label className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded bg-white/90 px-2 py-1 text-[10px] text-stone-600 shadow">
                <input
                  type="checkbox"
                  checked={Boolean(selected[product.id])}
                  onChange={(event) => setSelected((values) => ({ ...values, [product.id]: event.target.checked }))}
                />
                选择
              </label>
              <div className="h-36 bg-stone-100 bg-cover bg-center" style={{ backgroundImage: `url('${product.image || "/images/sanfangqixiang.jpg"}')` }} />
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-center justify-between text-[12.1px]">
                  <span className="text-brand">{productCategoryLabel(product.category)}</span>
                  <span className={product.status === "PUBLISHED" ? "text-tea" : "text-stone-400"}>
                    {product.status === "PUBLISHED" ? "已上架" : "草稿"}
                  </span>
                </div>
                <h3 className="font-serif text-base font-semibold">{product.title}</h3>
                <p className="line-clamp-2 text-xs text-stone-500">{product.summary}</p>
                <div className="mt-auto flex items-center justify-between pt-2">
                  <span className="text-brand font-semibold">{formatPrice(product.price)}</span>
                  <span className="text-[12.1px] text-stone-400">
                    库存 {product.stock} · 订单 {product.orderCount}
                    {product.stock <= 0 ? (
                      <span className="ml-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-600">售罄</span>
                    ) : product.stock <= 5 ? (
                      <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">低库存</span>
                    ) : null}
                  </span>
                </div>
                <div className="flex gap-2 pt-1">
                  <button className="btn-ghost flex-1 py-1.5 text-xs" onClick={() => setStatus(product, product.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED")}>
                    {product.status === "PUBLISHED" ? "下架" : "上架"}
                  </button>
                  <button className="btn-ghost inline-flex items-center justify-center px-3 py-1.5" onClick={() => startEdit(product)} aria-label="编辑">
                    <Pencil size={14} />
                  </button>
                  <button className="btn-ghost inline-flex items-center justify-center px-3 py-1.5 text-brand" onClick={() => remove(product)} aria-label="删除">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-400">
          {query.trim() ? "没有找到匹配的商品，换个关键词试试。" : "还没有商品，点右上角「新增商品」上架第一件吧。"}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-xs">
          <button className="btn-ghost py-1.5" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            上一页
          </button>
          <span className="text-stone-500">第 {currentPage} / {totalPages} 页</span>
          <button className="btn-ghost py-1.5" disabled={currentPage >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>
            下一页
          </button>
        </div>
      )}
    </div>
  );
}
