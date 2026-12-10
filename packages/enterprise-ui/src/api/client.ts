import { createHttpEnterpriseClient } from "./http-client";
import { createLocalEnterpriseClient } from "./local-client";
import type { EnterpriseApiClient } from "./types";

export type EnterpriseApiMode = "local" | "http";

let cachedClient: EnterpriseApiClient | null = null;

function resolveApiMode(): EnterpriseApiMode {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const configured = env?.VITE_ENTERPRISE_API_MODE?.trim().toLowerCase();
    if (configured === "http") return "http";
    if (configured === "local") return "local";
    return env?.VITE_ENTERPRISE_API_URL ? "http" : "local";
}

function resolveApiBaseUrl(): string {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    return env?.VITE_ENTERPRISE_API_URL?.trim() || "/api/v1";
}

/**
 * 获取全局唯一企业 API 客户端：
 * - AI Studio / 纯前端预览默认走 local 模式（完整状态机 + 本地持久化）
 * - 私有化 Docker Compose 部署设置 VITE_ENTERPRISE_API_MODE=http 后直连 /api/v1/*
 */
export function getEnterpriseClient(): EnterpriseApiClient {
    if (!cachedClient) {
        cachedClient =
            resolveApiMode() === "http"
                ? createHttpEnterpriseClient(resolveApiBaseUrl())
                : createLocalEnterpriseClient();
    }
    return cachedClient;
}

export function setEnterpriseClient(client: EnterpriseApiClient): void {
    cachedClient = client;
}
