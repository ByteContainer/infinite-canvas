import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { resolveDefaultCreateMode } from "@peboz/enterprise-ui";
import CreatePage from "@infinite-canvas/workbench/pages/create";
import { useEffectiveConfig } from "@workbench/stores/use-config-store";
import {
    hasRecentPebozDraft,
    replayPebozCreateDraftIfStrictUnmount,
    stagePebozCreateDraft,
} from "@/startup/create-draft-bridge";

/**
 * 创作页路由包装器（零上游修改）：
 * 1. 无企业文本模型且直接访问空白 /create 时，预注入「图片创作」默认模式，避免落入空模型的 Agent 模式；
 * 2. 在 React.StrictMode 开发态首次模拟卸载时自动补投一次参考图草稿，确保「作为参考继续」100% 带出缩略图；
 * 3. 提供 peboz-composer-scope 作用域以优化 390px 窄屏工具栏换行。
 */
function StrictDraftReplayAnchor() {
    useEffect(() => {
        return () => {
            replayPebozCreateDraftIfStrictUnmount();
        };
    }, []);
    return null;
}

export function PebozCreateRoute() {
    const [searchParams] = useSearchParams();
    const config = useEffectiveConfig();
    const seededDefaultRef = useRef(false);

    const hasSession = Boolean(searchParams.get("session"));
    const hasPrompt = Boolean(searchParams.get("prompt"));
    const hasExplicitType = Boolean(searchParams.get("type"));

    if (!seededDefaultRef.current && !hasSession && !hasPrompt && !hasExplicitType && !hasRecentPebozDraft()) {
        seededDefaultRef.current = true;
        const defaultMode = resolveDefaultCreateMode(Boolean(config.textModel));
        if (defaultMode === "image") {
            stagePebozCreateDraft({ type: "image", files: [] });
        }
    }

    return (
        <div className="peboz-composer-scope h-full min-h-0">
            <StrictDraftReplayAnchor />
            <CreatePage />
        </div>
    );
}
