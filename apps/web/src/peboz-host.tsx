import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { PluginLayoutProps } from "@infinite-canvas/plugin-sdk";
import { applicationActions, layouts } from "@infinite-canvas/plugin-sdk/builtin";
import { AppSidebar } from "@infinite-canvas/workbench/components/layout/app-sidebar";
import { AppTopBar } from "@infinite-canvas/workbench/components/layout/app-top-bar";
import { AppTopNav } from "@infinite-canvas/workbench/components/layout/app-top-nav";
import { registerBuiltinApplicationActions } from "@infinite-canvas/workbench/components/layout/builtin-application-actions";
import { builtinPlugin } from "@infinite-canvas/workbench/lib/plugins/registry";
import "@infinite-canvas/workbench/lib/plugins/runtime";
import { usePluginStore } from "@workbench/stores/use-plugin-store";
import { useThemeStore } from "@workbench/stores/use-theme-store";
import {
    PebozCanvasBalanceHint,
    PebozPreferencesModal,
    PebozSidebarBrand,
    PebozSidebarFooter,
    useEnterpriseStore,
} from "@peboz/enterprise-ui";

const HIDDEN_UPSTREAM_ACTIONS = new Set([
    "builtin:version",
    "builtin:github",
    "builtin:docs",
    "builtin:config",
]);

let registered = false;

function PebozPreferencesTrigger() {
    const [open, setOpen] = useState(false);
    const theme = useThemeStore((s) => s.theme);
    const setTheme = useThemeStore((s) => s.setTheme);
    const isAdmin = useEnterpriseStore((s) => s.session?.user.platformRole === "platform_admin");

    const openAdvancedConfig = isAdmin
        ? () => {
              void import("@workbench/stores/use-config-store").then(({ useConfigStore }) => {
                  useConfigStore.getState().openConfigDialog(false);
              });
          }
        : undefined;

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                title="工作台偏好设置"
                aria-label="工作台偏好设置"
                data-testid="peboz-preferences-trigger"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
                <SlidersHorizontal className="h-4 w-4" />
            </button>
            <PebozPreferencesModal
                open={open}
                onClose={() => setOpen(false)}
                theme={theme}
                onChangeTheme={setTheme}
                onOpenAdvancedConfig={openAdvancedConfig}
            />
        </>
    );
}

function PebozStudioFrame({ items, actions, children }: PluginLayoutProps) {
    const isAdmin = useEnterpriseStore((s) => s.session?.user.platformRole === "platform_admin");
    const visibleItems = isAdmin ? items : items.filter((item) => item.id !== "admin");

    const [isDesktop, setIsDesktop] = useState(
        () =>
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(min-width: 64rem)").matches,
    );
    const [sidebarCollapsed, setSidebarCollapsed] = useState(
        () => typeof window !== "undefined" && localStorage.getItem("workbench-sidebar-collapsed") === "1",
    );

    const toggleSidebar = () =>
        setSidebarCollapsed((value) => {
            const next = !value;
            try {
                localStorage.setItem("workbench-sidebar-collapsed", next ? "1" : "0");
            } catch {
                // 忽略隐私模式写入限制
            }
            return next;
        });

    useEffect(() => {
        const query = window.matchMedia("(min-width: 64rem)");
        const update = () => setIsDesktop(query.matches);
        update();
        query.addEventListener("change", update);
        return () => query.removeEventListener("change", update);
    }, []);

    if (!isDesktop) {
        return (
            <div className="flex h-full min-h-0 min-w-0 flex-col">
                <AppTopNav items={visibleItems} brand={<PebozSidebarBrand />} actions={actions} />
                {children}
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 min-w-0">
            <div
                style={{ width: sidebarCollapsed ? 64 : 220 }}
                className="flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-foreground/[0.025] transition-[width] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
                <div className="flex min-h-0 flex-1 overflow-hidden [&>aside]:!h-full [&>aside]:!w-full [&>aside]:!border-r-0 [&>aside]:!bg-transparent">
                    <AppSidebar
                        items={visibleItems}
                        brand={<PebozSidebarBrand collapsed={sidebarCollapsed} />}
                        collapsed={sidebarCollapsed}
                        onToggle={toggleSidebar}
                    />
                </div>
                <PebozSidebarFooter collapsed={sidebarCollapsed} />
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <AppTopBar actions={actions} />
                {children}
            </div>
        </div>
    );
}

/**
 * 在宿主插件注册表中以原生方式挂载 PEBOZ Studio 布局与顶栏状态动作：
 * - 不修改上游 packages/workbench 源码
 * - 隐藏开源版本标记（v1.0.0）、GitHub 链接、外部文档与个人 API Key 配置入口
 * - 替换为企业版「工作台偏好设置」弹窗，并融入工作区切换与人民币钱包
 */
export function registerPebozHostExtensions(): void {
    if (registered) return;
    registered = true;

    registerBuiltinApplicationActions();

    builtinPlugin.extensions.contribute(applicationActions, {
        id: "builtin:peboz-application-actions",
        value: {
            transform: ({ target, items }) => {
                if (target.region !== "status") return [...items];
                const cleaned = items.filter((item) => !HIDDEN_UPSTREAM_ACTIONS.has(item.id));
                const withPreferences = [
                    {
                        id: "builtin:peboz-preferences",
                        type: "content" as const,
                        title: "工作台偏好设置",
                        content: <PebozPreferencesTrigger />,
                    },
                    ...cleaned,
                ];
                if (target.variant === "canvas") {
                    return [
                        {
                            id: "builtin:peboz-canvas-balance",
                            type: "content" as const,
                            title: "工作区余额",
                            content: <PebozCanvasBalanceHint />,
                        },
                        ...withPreferences,
                    ];
                }
                return withPreferences;
            },
        },
    });

    builtinPlugin.extensions.contribute(layouts, {
        id: "builtin:peboz-studio-layout",
        value: {
            id: "builtin:peboz-studio-layout",
            name: "PEBOZ Studio",
            description: "PEBOZ Studio 企业工作台原生单栏精修布局",
            Frame: PebozStudioFrame,
        },
    });

    usePluginStore.setState({ layoutSelection: "builtin:peboz-studio-layout" });
}
