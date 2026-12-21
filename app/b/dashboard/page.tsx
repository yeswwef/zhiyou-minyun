/**
 * @module-note app/b/dashboard/page.tsx
 * 商户端／数据总览页面。沿用票务中心的后台视觉语言，趋势改为折线图。
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  Clock3,
  GraduationCap,
  Package,
  ReceiptText,
  Wallet,
} from "lucide-react";

type Dashboard = {
  summary: {
    productTotal: number;
    productPublished: number;
    orderTotal: number;
    orderByStatus: { PENDING: number; PAID: number; VERIFIED: number; CANCELLED: number };
    revenueYuan: number;
    refundCount: number;
    refundAmountYuan: number;
    enrollmentTotal: number;
    enrollmentPending: number;
    workTotal: number;
    classTotal: number;
  };
  trend: Array<{ label: string; orders: number; revenueYuan: number; enrollments: number }>;
  profile: {
    tiers: Array<{ label: string; count: number }>;
    categories: Array<{ label: string; count: number }>;
    topBuyers: Array<{ name: string; orders: number; amountYuan: number }>;
  };
  reviews: {
    count: number;
    average: number;
    items: Array<{
      id: string;
      rating: number;
      content: string;
      createdAt: string;
      productTitle: string;
      buyerName: string;
    }>;
  };
};

const CHART_WIDTH = 760;
const CHART_HEIGHT = 250;
const PAD = { left: 36, right: 20, top: 22, bottom: 38 };
const INNER_WIDTH = CHART_WIDTH - PAD.left - PAD.right;
const INNER_HEIGHT = CHART_HEIGHT - PAD.top - PAD.bottom;

/**
 * 渲染商户端／数据总览界面及其子组件。
 * 接口协作：/api/merchant/dashboard。
 */
export default function MerchantDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [merchantStatus, setMerchantStatus] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState("");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((response) => response.json())
      .then((payload: { user?: { merchantStatus?: string | null; merchantRejectReason?: string | null } | null }) => {
        setMerchantStatus(payload.user?.merchantStatus ?? null);
        setRejectReason(payload.user?.merchantRejectReason ?? null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/merchant/dashboard")
      .then(async (response) => {
        if (response.status === 401) throw new Error("请先登录商户端账号");
        return response.json() as Promise<Dashboard>;
      })
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div className="admin-panel py-12 text-center text-sm text-stone-500">
        {error}
        <Link href="/login" className="ml-2 text-[#b84434]">
          去登录
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="admin-panel py-12 text-center text-sm text-stone-500">正在加载看板数据……</div>;
  }

  const { summary, trend, profile, reviews } = data;
  const reviewProducts = [...new Set(reviews.items.map((item) => item.productTitle))];
  const visibleReviews = reviewFilter ? reviews.items.filter((item) => item.productTitle === reviewFilter) : reviews.items;
  const maxCategory = Math.max(1, ...profile.categories.map((item) => item.count));
  const maxTier = Math.max(1, ...profile.tiers.map((item) => item.count));
  const maxValue = Math.max(1, ...trend.flatMap((day) => [day.orders, day.enrollments]));
  const chartMax = Math.max(4, Math.ceil(maxValue / 4) * 4);
  const totalOrders = trend.reduce((sum, day) => sum + day.orders, 0);
  const totalEnrollments = trend.reduce((sum, day) => sum + day.enrollments, 0);
  const totalRevenue = trend.reduce((sum, day) => sum + day.revenueYuan, 0);

  const xAt = (index: number) => PAD.left + (trend.length > 1 ? (INNER_WIDTH / (trend.length - 1)) * index : 0);
  const yAt = (value: number) => PAD.top + INNER_HEIGHT - (value / chartMax) * INNER_HEIGHT;
  const linePath = (key: "orders" | "enrollments") =>
    trend.map((day, index) => `${index ? "L" : "M"}${xAt(index)},${yAt(day[key])}`).join(" ");
  const areaPath = `${linePath("orders")} L${xAt(trend.length - 1)},${PAD.top + INNER_HEIGHT} L${xAt(0)},${PAD.top + INNER_HEIGHT} Z`;
  const ticks = Array.from({ length: 5 }, (_, index) => (chartMax / 4) * index);

  const kpis = [
    {
      label: "在售商品",
      value: summary.productPublished,
      suffix: "件",
      hint: `共 ${summary.productTotal} 件商品`,
      icon: Package,
      tone: "green",
    },
    {
      label: "订单总数",
      value: summary.orderTotal,
      suffix: "单",
      hint: `待支付 ${summary.orderByStatus.PENDING} · 已退款 ${summary.refundCount}`,
      icon: ReceiptText,
      tone: "red",
    },
    {
      label: "成交额",
      value: `¥${summary.revenueYuan.toLocaleString("zh-CN")}`,
      suffix: "",
      hint: `已核销 ${summary.orderByStatus.VERIFIED} · 退款 ¥${summary.refundAmountYuan.toLocaleString("zh-CN")}`,
      icon: Wallet,
      tone: "amber",
    },
    {
      label: "待核销",
      value: summary.orderByStatus.PAID,
      suffix: "单",
      hint: "已支付待核销",
      icon: ClipboardCheck,
      tone: "teal",
    },
    {
      label: "体验课报名",
      value: summary.enrollmentTotal,
      suffix: "人",
      hint: `待确认 ${summary.enrollmentPending}`,
      icon: GraduationCap,
      tone: "plum",
    },
  ];

  return (
    <div className="admin-page">
      {merchantStatus === "PENDING" && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          店铺资料已提交，正在等待平台审核。审核通过后，商品与体验课才会面向游客展示。
        </div>
      )}
      {merchantStatus === "REJECTED" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <span>入驻审核未通过：{rejectReason || "请补充店铺资料后重新提交"}</span>
          <Link href="/b/settings" className="rounded bg-[#b84434] px-3 py-1.5 text-white">
            去账户设置完善并重新提交
          </Link>
        </div>
      )}
      <div className="admin-page-head">
        <div>
          <p>MERCHANT OVERVIEW</p>
          <h1>经营看板</h1>
          <span>掌握商品、订单与体验课的经营态势，读懂来店游客的偏好。</span>
        </div>
        <div className="admin-date">
          <Clock3 size={16} />
          <span>{new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })}</span>
        </div>
      </div>

      <div className="admin-metric-grid merchant-metric-grid">
        {kpis.map(({ label, value, suffix, hint, icon: Icon, tone }) => (
          <section className={`admin-metric ${tone}`} key={label}>
            <div>
              <p>{label}</p>
              <strong>{value}<small>{suffix}</small></strong>
              <span>{hint}</span>
            </div>
            <i><Icon size={22} /></i>
          </section>
        ))}
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <p>TRAFFIC TREND</p>
            <h2>近 7 天客流趋势</h2>
          </div>
          <div className="admin-chart-legend">
            <span className="booked">每日订单</span>
            <span className="enrolled">体验课报名</span>
          </div>
        </div>

        <div className="merchant-chart">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-label={`近 7 天订单 ${totalOrders} 单，体验课报名 ${totalEnrollments} 人`}
          >
            <defs>
              <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b84434" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#b84434" stopOpacity="0" />
              </linearGradient>
            </defs>

            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={CHART_WIDTH - PAD.right}
                  y1={yAt(tick)}
                  y2={yAt(tick)}
                  className="merchant-chart-gridline"
                />
                <text x={PAD.left - 10} y={yAt(tick) + 4} textAnchor="end" className="merchant-chart-axis">
                  {Math.round(tick)}
                </text>
              </g>
            ))}

            <path d={areaPath} fill="url(#trend-area)" />
            <path d={linePath("orders")} className="merchant-chart-line orders" />
            <path d={linePath("enrollments")} className="merchant-chart-line enrollments" />

            {trend.map((day, index) => (
              <g key={day.label}>
                <text x={xAt(index)} y={CHART_HEIGHT - 12} textAnchor="middle" className="merchant-chart-axis">
                  {day.label}
                </text>
                <g className="merchant-chart-point">
                  <circle cx={xAt(index)} cy={yAt(day.orders)} r="8" className="merchant-chart-hit" />
                  <circle cx={xAt(index)} cy={yAt(day.orders)} r="4" className="merchant-chart-dot orders" />
                  <title>{`${day.label} · 订单 ${day.orders} 单 · 成交 ¥${day.revenueYuan}`}</title>
                </g>
                <g className="merchant-chart-point">
                  <circle cx={xAt(index)} cy={yAt(day.enrollments)} r="8" className="merchant-chart-hit" />
                  <circle cx={xAt(index)} cy={yAt(day.enrollments)} r="3.4" className="merchant-chart-dot enrollments" />
                  <title>{`${day.label} · 体验课报名 ${day.enrollments} 人`}</title>
                </g>
              </g>
            ))}
          </svg>
          <p className="admin-chart-note">
            近 7 天合计 {totalOrders} 单 · 报名 {totalEnrollments} 人 · 成交 ¥{totalRevenue.toLocaleString("zh-CN")}
          </p>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div><p>SPENDING TIERS</p><h2>游客消费档位</h2></div>
            <span className="admin-panel-total">{summary.orderTotal} 单</span>
          </div>
          <div className="merchant-bars">
            {profile.tiers.map((tier) => (
              <div key={tier.label}>
                <div className="merchant-bar-label"><span>{tier.label}</span><b>{tier.count} 人</b></div>
                <div className="merchant-bar-track">
                  <div
                    className="merchant-bar-fill earth"
                    style={{ width: `${(tier.count / maxTier) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div><p>CATEGORY PREFERENCE</p><h2>游客类别偏好</h2></div>
          </div>
          {profile.categories.length ? (
            <div className="merchant-bars">
              {profile.categories.map((item) => (
                <div key={item.label}>
                  <div className="merchant-bar-label"><span>{item.label}</span><b>{item.count} 单</b></div>
                  <div className="merchant-bar-track">
                    <div
                      className="merchant-bar-fill sea"
                      style={{ width: `${(item.count / maxCategory) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="admin-empty-row">暂无订单数据</p>
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div><p>TOP VISITORS</p><h2>活跃游客 Top 5</h2></div>
          </div>
          {profile.topBuyers.length ? (
            <div className="merchant-visitor-list">
              {profile.topBuyers.map((buyer, index) => (
                <div key={buyer.name}>
                  <span className="merchant-rank">{String(index + 1).padStart(2, "0")}</span>
                  <div><b>{buyer.name}</b><small>{buyer.orders} 笔订单</small></div>
                  <strong>¥{buyer.amountYuan.toLocaleString("zh-CN")}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="admin-empty-row">暂无消费数据</p>
          )}
        </section>
      </div>

      <section className="admin-panel mt-5">
        <div className="admin-panel-heading">
          <div><p>CUSTOMER REVIEWS</p><h2>客户评价</h2></div>
          <div className="flex flex-wrap items-center gap-2">
            {reviews.count > 0 && (
              <span className="admin-panel-total">
                平均 {reviews.average.toFixed(1)} 分 · {reviews.count} 条
              </span>
            )}
            {reviewProducts.length > 1 && (
              <select
                className="input max-w-48 py-1.5 text-xs"
                value={reviewFilter}
                onChange={(event) => setReviewFilter(event.target.value)}
                aria-label="按商品筛选评价"
              >
                <option value="">全部商品</option>
                {reviewProducts.map((title) => (
                  <option key={title} value={title}>{title}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        {reviews.items.length ? (
          <div className="grid max-h-[420px] gap-3 overflow-y-auto pr-1 md:grid-cols-2">
            {visibleReviews.map((review) => (
              <div key={review.id} className="rounded-lg border border-stone-200 bg-white p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{review.buyerName}</span>
                  <span className="text-amber-500">
                    {"★".repeat(review.rating)}
                    <span className="text-stone-300">{"☆".repeat(5 - review.rating)}</span>
                  </span>
                </div>
                <p className="mt-1 text-stone-400">{review.productTitle} · {new Date(review.createdAt).toLocaleDateString("zh-CN")}</p>
                <p className="mt-2 leading-6 text-stone-600">{review.content}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="admin-empty-row">还没有客户评价，游客在商品详情页评价后会展示在这里。</p>
        )}
      </section>
    </div>
  );
}
