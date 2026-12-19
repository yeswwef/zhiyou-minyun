"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

type NetworkInformation = {
  saveData?: boolean;
};

function useVideoEnabled() {
  const subscribe = useCallback((onChange: () => void) => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = window.matchMedia("(max-width: 760px)");
    reduceMotion.addEventListener("change", onChange);
    mobile.addEventListener("change", onChange);
    return () => {
      reduceMotion.removeEventListener("change", onChange);
      mobile.removeEventListener("change", onChange);
    };
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const mobile = window.matchMedia("(max-width: 760px)").matches;
      const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
      return !reduceMotion && !mobile && !connection?.saveData;
    },
    () => false,
  );
}

/**
 * 登录页背景：桌面端延迟加载 18–25 秒福州夜景循环视频。
 * 移动端、省流量模式、减少动态偏好或加载失败时，只显示海报。
 */
export function LoginBackdrop() {
  const showVideo = useVideoEnabled();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div className="login-backdrop" aria-hidden="true">
      {showVideo && !failed && (
        <video
          className={ready ? "login-backdrop-video is-ready" : "login-backdrop-video"}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/images/login/fuzhou-night-poster.jpg"
          onCanPlay={() => setReady(true)}
          onError={() => setFailed(true)}
        >
          <source src="/video/fuzhou-login-loop.mp4" type="video/mp4" />
        </video>
      )}
      <div className="login-backdrop-scrim" />
    </div>
  );
}
