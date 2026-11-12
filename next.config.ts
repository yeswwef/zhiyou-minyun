/**
 * @module-note next.config.ts
 * 项目构建配置：定义工具运行方式，不是业务请求入口。修改后需按对应工具要求重启或重新构建。
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 允许通过本机 IP 或 127.0.0.1 访问开发资源，避免 dev 模式拦截跨源请求导致页面空白
  allowedDevOrigins: ["localhost", "127.0.0.1", "10.61.54.245"],
};

export default nextConfig;
