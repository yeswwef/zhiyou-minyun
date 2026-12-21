/**
 * @module-note app/api/merchant/upload/route.ts
 * 商户图片上传：保存到 public/uploads/merchant，返回站内访问路径。
 */
import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { guardMerchant } from "@/lib/roles";

const MAX_BYTES = 5 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** 上传单张图片（JPG/PNG/WebP，5MB 以内）。 */
export async function POST(request: NextRequest) {
  const guard = await guardMerchant();
  if (!guard.ok) return guard.response;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ ok: false, error: "请选择要上传的图片" }, { status: 400 });
  }
  const extension = MIME_EXTENSIONS[file.type];
  if (!extension) {
    return NextResponse.json({ ok: false, error: "图片仅支持 JPG、PNG、WebP 格式" }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "图片大小需在 5MB 以内" }, { status: 400 });
  }

  const directory = path.join(process.cwd(), "public", "uploads", "merchant");
  await mkdir(directory, { recursive: true });
  const filename = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, filename), Buffer.from(await file.arrayBuffer()));

  return NextResponse.json({ ok: true, url: `/uploads/merchant/${filename}` }, { status: 201 });
}
