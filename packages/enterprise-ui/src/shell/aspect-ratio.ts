import type { EnterpriseModel } from "../api/types";

export interface AspectRatioOption {
    ratio: string;
    label: string;
    w: number;
    h: number;
}

export const ASPECT_RATIO_OPTIONS: readonly AspectRatioOption[] = [
    { ratio: "1:1", label: "方形", w: 1, h: 1 },
    { ratio: "4:3", label: "画册横图", w: 4, h: 3 },
    { ratio: "3:4", label: "海报竖图", w: 3, h: 4 },
    { ratio: "16:9", label: "宽银幕", w: 16, h: 9 },
    { ratio: "9:16", label: "竖屏短片", w: 9, h: 16 },
    { ratio: "3:2", label: "相机横幅", w: 3, h: 2 },
    { ratio: "2:3", label: "杂志竖幅", w: 2, h: 3 },
] as const;

export interface PixelDimensions {
    width: number;
    height: number;
}

function roundTo64(value: number): number {
    return Math.max(256, Math.round(value / 64) * 64);
}

/**
 * 按画幅比例与清晰度档位计算标准输出像素尺寸（长边基准对齐 64 像素步进）。
 */
export function computePixelDimensions(aspectRatio: string, resolution: string): PixelDimensions {
    const found = ASPECT_RATIO_OPTIONS.find((item) => item.ratio === aspectRatio) ?? ASPECT_RATIO_OPTIONS[0];
    const norm = resolution.trim().toLowerCase();

    if (norm === "1080p") {
        if (found.w === found.h) return { width: 1080, height: 1080 };
        if (found.w > found.h) {
            return { width: 1920, height: Math.round((1920 * found.h) / found.w) };
        }
        return { width: Math.round((1920 * found.w) / found.h), height: 1920 };
    }

    const longEdge = norm === "4k" ? 2560 : 1536;
    if (found.w === found.h) {
        const edge = norm === "4k" ? 2048 : 1024;
        return { width: edge, height: edge };
    }
    if (found.w > found.h) {
        return {
            width: roundTo64(longEdge),
            height: roundTo64((longEdge * found.h) / found.w),
        };
    }
    return {
        width: roundTo64((longEdge * found.w) / found.h),
        height: roundTo64(longEdge),
    };
}

/**
 * 为所选模型 + 清晰度 + 时长匹配对应的规格定价键（specKey）。
 */
export function resolveModelSpecKey(
    model: EnterpriseModel,
    resolution: string,
    durationSec?: number,
): string {
    const resLower = resolution.trim().toLowerCase();
    if (model.modality === "video") {
        const dur = durationSec ?? model.capabilities.durationsSec?.[0] ?? 5;
        const exact = `video:${resLower}:${dur}s`;
        if (model.prices.some((p) => p.specKey === exact)) return exact;
        const byDur = model.prices.find((p) => p.specKey.endsWith(`:${dur}s`));
        if (byDur) return byDur.specKey;
    } else if (model.modality === "image") {
        const exact = `image:${resLower}`;
        if (model.prices.some((p) => p.specKey === exact)) return exact;
    }
    return model.prices[0]?.specKey ?? "image:2k";
}
