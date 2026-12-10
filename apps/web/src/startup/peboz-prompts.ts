import { browserStores } from "@workbench/services/storage/browser-stores";
import { browserStorageTransaction, readIDBRequest } from "@workbench/utils/indexed-db";
import type { PromptSource } from "@workbench/services/api/prompt-source-presets";
import type { RawPrompt } from "@workbench/services/api/prompt-source-runtime";
import { usePromptSourceStore } from "@workbench/stores/use-prompt-source-store";

const PEBOZ_PROMPTS_VERSION_KEY = "peboz-studio:prompt-library-version";
const PEBOZ_PROMPTS_VERSION = "v1";

interface ArtworkSpec {
    width: number;
    height: number;
    tone: "light" | "dark" | "stone" | "obsidian";
    eyebrow: string;
    title: string;
    spec: string;
    motif: "pedestal" | "dial" | "bottle" | "atrium" | "showroom" | "facade" | "keynote" | "cinema";
}

function buildStudioArtworkUrl(spec: ArtworkSpec): string {
    const { width: w, height: h, tone, eyebrow, title, spec: meta, motif } = spec;
    const palette =
        tone === "dark"
            ? { bg1: "#19191c", bg2: "#0d0d0f", surface: "#242429", ink: "#f5f5f7", muted: "#8c8c94", line: "rgba(255,255,255,0.10)", accent: "#e4e4e7" }
            : tone === "obsidian"
              ? { bg1: "#232327", bg2: "#111113", surface: "#2e2e34", ink: "#fafafa", muted: "#9898a0", line: "rgba(255,255,255,0.12)", accent: "#d4d4d8" }
              : tone === "stone"
                ? { bg1: "#ecebe7", bg2: "#dad8d2", surface: "#f6f5f2", ink: "#141414", muted: "#6c6b66", line: "rgba(17,17,17,0.09)", accent: "#27272a" }
                : { bg1: "#f7f7f8", bg2: "#e8e8ec", surface: "#ffffff", ink: "#111111", muted: "#71717a", line: "rgba(17,17,17,0.08)", accent: "#18181b" };

    const cx = Math.round(w / 2);
    const cy = Math.round(h * 0.48);

    let graphic = "";
    if (motif === "pedestal") {
        graphic = `
            <polygon points="${cx - 190},${cy + 170} ${cx + 190},${cy + 170} ${cx + 150},${cy + 55} ${cx - 150},${cy + 55}" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            <rect x="${cx - 150}" y="${cy + 55}" width="300" height="115" fill="${palette.surface}" opacity="0.88" stroke="${palette.line}" stroke-width="1.5"/>
            <circle cx="${cx}" cy="${cy - 45}" r="88" fill="none" stroke="${palette.accent}" stroke-width="18"/>
            <rect x="${cx - 98}" y="${cy - 50}" width="32" height="72" rx="14" fill="${palette.accent}"/>
            <rect x="${cx + 66}" y="${cy - 50}" width="32" height="72" rx="14" fill="${palette.accent}"/>
            <ellipse cx="${cx}" cy="${cy + 62}" rx="108" ry="12" fill="${palette.ink}" opacity="0.12"/>
        `;
    } else if (motif === "dial") {
        graphic = `
            <circle cx="${cx}" cy="${cy}" r="168" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            <circle cx="${cx}" cy="${cy}" r="126" fill="none" stroke="${palette.accent}" stroke-width="1.5" stroke-dasharray="3 9"/>
            <circle cx="${cx}" cy="${cy}" r="94" fill="${palette.bg1}" stroke="${palette.line}" stroke-width="2"/>
            <circle cx="${cx}" cy="${cy}" r="36" fill="${palette.accent}"/>
            <line x1="${cx}" y1="${cy - 126}" x2="${cx}" y2="${cy - 98}" stroke="${palette.ink}" stroke-width="3"/>
        `;
    } else if (motif === "bottle") {
        graphic = `
            <ellipse cx="${cx + 38}" cy="${cy + 178}" rx="126" ry="18" fill="${palette.ink}" opacity="0.10"/>
            <rect x="${cx - 28}" y="${cy - 160}" width="56" height="58" rx="4" fill="${palette.accent}"/>
            <rect x="${cx - 78}" y="${cy - 102}" width="156" height="270" rx="14" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            <rect x="${cx - 52}" y="${cy - 26}" width="104" height="106" fill="${palette.bg1}" stroke="${palette.line}" stroke-width="1"/>
            <line x1="${cx - 32}" y1="${cy + 12}" x2="${cx + 32}" y2="${cy + 12}" stroke="${palette.ink}" stroke-width="2"/>
            <line x1="${cx - 22}" y1="${cy + 30}" x2="${cx + 22}" y2="${cy + 30}" stroke="${palette.muted}" stroke-width="1.5"/>
        `;
    } else if (motif === "atrium") {
        graphic = `
            <polygon points="${w * 0.14},${h * 0.16} ${w * 0.62},${h * 0.16} ${w * 0.86},${h * 0.78} ${w * 0.36},${h * 0.78}" fill="${palette.surface}" opacity="0.72"/>
            <rect x="${w * 0.14}" y="${h * 0.24}" width="${w * 0.16}" height="${h * 0.54}" fill="${palette.bg2}" opacity="0.75"/>
            <rect x="${w * 0.44}" y="${h * 0.32}" width="${w * 0.14}" height="${h * 0.46}" fill="${palette.accent}" opacity="0.18"/>
            <line x1="${w * 0.14}" y1="${h * 0.78}" x2="${w * 0.86}" y2="${h * 0.78}" stroke="${palette.line}" stroke-width="2"/>
        `;
    } else if (motif === "showroom") {
        graphic = `
            <rect x="${w * 0.10}" y="${h * 0.22}" width="${w * 0.80}" height="${h * 0.52}" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            <line x1="${w * 0.18}" y1="${h * 0.28}" x2="${w * 0.82}" y2="${h * 0.28}" stroke="${palette.accent}" stroke-width="3" opacity="0.8"/>
            <rect x="${w * 0.22}" y="${h * 0.52}" width="92" height="104" fill="${palette.bg2}" stroke="${palette.line}"/>
            <rect x="${w * 0.44}" y="${h * 0.46}" width="118" height="132" fill="${palette.bg2}" stroke="${palette.line}"/>
            <rect x="${w * 0.70}" y="${h * 0.55}" width="84" height="90" fill="${palette.bg2}" stroke="${palette.line}"/>
        `;
    } else if (motif === "facade") {
        graphic = `
            <rect x="${w * 0.16}" y="${h * 0.18}" width="${w * 0.68}" height="${h * 0.60}" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            ${[0.28, 0.40, 0.52, 0.64, 0.76].map((r) => `<line x1="${w * r}" y1="${h * 0.18}" x2="${w * r}" y2="${h * 0.78}" stroke="${palette.line}" stroke-width="1"/>`).join("")}
            ${[0.30, 0.42, 0.54, 0.66].map((r) => `<line x1="${w * 0.16}" y1="${h * r}" x2="${w * 0.84}" y2="${h * r}" stroke="${palette.line}" stroke-width="1"/>`).join("")}
            <rect x="${w * 0.40}" y="${h * 0.30}" width="${w * 0.12}" height="${h * 0.12}" fill="${palette.accent}" opacity="0.72"/>
            <rect x="${w * 0.52}" y="${h * 0.42}" width="${w * 0.12}" height="${h * 0.12}" fill="${palette.accent}" opacity="0.34"/>
            <rect x="${w * 0.28}" y="${h * 0.54}" width="${w * 0.12}" height="${h * 0.12}" fill="${palette.accent}" opacity="0.48"/>
        `;
    } else if (motif === "keynote") {
        graphic = `
            <radialGradient id="spot" cx="50%" cy="42%" r="48%">
                <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
                <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
            </radialGradient>
            <rect x="0" y="0" width="${w}" height="${h}" fill="url(#spot)"/>
            <polygon points="${cx},${cy - 120} ${cx + 155},${cy + 95} ${cx - 155},${cy + 95}" fill="none" stroke="${palette.accent}" stroke-width="2.5"/>
            <polygon points="${cx},${cy - 68} ${cx + 96},${cy + 65} ${cx - 96},${cy + 65}" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
        `;
    } else {
        graphic = `
            <rect x="${w * 0.10}" y="${h * 0.20}" width="${w * 0.80}" height="${h * 0.54}" rx="4" fill="${palette.surface}" stroke="${palette.line}" stroke-width="1.5"/>
            <line x1="${w * 0.10}" y1="${h * 0.30}" x2="${w * 0.90}" y2="${h * 0.30}" stroke="${palette.line}"/>
            <line x1="${w * 0.10}" y1="${h * 0.64}" x2="${w * 0.90}" y2="${h * 0.64}" stroke="${palette.line}"/>
            <circle cx="${cx}" cy="${h * 0.47}" r="42" fill="none" stroke="${palette.accent}" stroke-width="2"/>
            <polygon points="${cx - 10},${h * 0.47 - 14} ${cx + 18},${h * 0.47} ${cx - 10},${h * 0.47 + 14}" fill="${palette.accent}"/>
            <line x1="${w * 0.22}" y1="${h * 0.70}" x2="${w * 0.58}" y2="${h * 0.70}" stroke="${palette.accent}" stroke-width="3"/>
            <line x1="${w * 0.58}" y1="${h * 0.70}" x2="${w * 0.78}" y2="${h * 0.70}" stroke="${palette.line}" stroke-width="3"/>
        `;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
        <defs>
            <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="${palette.bg1}"/>
                <stop offset="100%" stop-color="${palette.bg2}"/>
            </linearGradient>
        </defs>
        <rect width="${w}" height="${h}" fill="url(#bg)"/>
        <rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="${palette.line}" stroke-width="1"/>
        ${graphic}
        <text x="48" y="64" fill="${palette.muted}" font-family="SF Mono,ui-monospace,monospace" font-size="13" letter-spacing="1.6">${eyebrow}</text>
        <text x="48" y="${h - 74}" fill="${palette.ink}" font-family="SF Pro Display,PingFang SC,sans-serif" font-size="24" font-weight="600">${title}</text>
        <text x="48" y="${h - 44}" fill="${palette.muted}" font-family="SF Mono,ui-monospace,monospace" font-size="13">${meta}</text>
    </svg>`;

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, " ").trim())}`;
}

interface PebozPromptPack {
    id: string;
    name: string;
    items: RawPrompt[];
}

const NOW_ISO = "2026-12-09T09:00:00.000Z";

function buildPromptPacks(): PebozPromptPack[] {
    return [
        {
            id: "peboz-pack-product",
            name: "品牌产品摄影",
            items: [
                {
                    id: "peboz-prd-01",
                    title: "哑光石灰岩陈列台 · 无线耳机静物",
                    prompt: "极简建筑摄影风格，哑光石灰岩几何陈列台上的哑黑头戴式耳机，柔和北向自然窗光，细腻材质纹理与克制阴影层次，中画幅商业画册质感，干净留白构图",
                    description: "适用于消费电子与工业设计产品主视觉、官网首屏与印刷画册。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 800,
                        height: 1000,
                        tone: "light",
                        eyebrow: "PEBOZ · PRODUCT STILL",
                        title: "哑光石灰岩陈列静物",
                        spec: "4:5 · 2K / 4K · NORTH LIGHT",
                        motif: "pedestal",
                    }),
                    referenceImageUrls: [],
                    tags: ["静物摄影", "工业设计", "自然光"],
                    preview: "哑光石灰岩几何陈列台 · 商业画册质感",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "4:5",
                },
                {
                    id: "peboz-prd-02",
                    title: "阳极氧化拉丝铝 · 精密旋钮微距",
                    prompt: "高端工业产品微距棚拍，CNC 阳极氧化深灰拉丝铝材精密旋钮特写，45 度冷白轮廓光勾勒倒角高光，极浅景深，德系工业设计画册质感",
                    description: "适用于精密硬件、音频设备与汽车内饰细节展示。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 800,
                        height: 800,
                        tone: "dark",
                        eyebrow: "PEBOZ · MACRO HARDWARE",
                        title: "拉丝铝材精密微距",
                        spec: "1:1 · 4K · RIM LIGHTING",
                        motif: "dial",
                    }),
                    referenceImageUrls: [],
                    tags: ["微距", "金属材质", "暗调棚拍"],
                    preview: "阳极氧化铝材倒角轮廓光 · 德系工业质感",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "1:1",
                },
                {
                    id: "peboz-prd-03",
                    title: "磨砂玻璃香氛 · 极简包装视觉",
                    prompt: "高级美妆与香氛广告静物，雾面磨砂厚底玻璃瓶置于浅米灰石材台面，午后斜射长影与柔和透光折射，黑白灰低饱和度编排，极简高端视觉",
                    description: "适用于护肤、香氛与生活方式品牌的季度新品发布。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 750,
                        height: 1000,
                        tone: "stone",
                        eyebrow: "PEBOZ · PACKAGING",
                        title: "磨砂玻璃香氛包装",
                        spec: "3:4 · 2K · SOFT SHADOW",
                        motif: "bottle",
                    }),
                    referenceImageUrls: [],
                    tags: ["包装视觉", "玻璃折射", "低饱和"],
                    preview: "雾面玻璃透光折射 · 极简高端视觉",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "3:4",
                },
            ],
        },
        {
            id: "peboz-pack-space",
            name: "空间与建筑光影",
            items: [
                {
                    id: "peboz-spc-01",
                    title: "清水混凝土美术馆 · 天窗光束中庭",
                    prompt: "现代极简主义美术馆中庭建筑摄影，素色清水混凝土墙面，斜射天窗光束在地面切割出锐利明暗几何，广角对称透视，静谧克制的空间秩序",
                    description: "适用于品牌空间提案、展览主视觉与建筑概念呈现。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 960,
                        height: 720,
                        tone: "stone",
                        eyebrow: "PEBOZ · ARCHITECTURE",
                        title: "清水混凝土美术馆中庭",
                        spec: "4:3 · 4K · SKYLIGHT",
                        motif: "atrium",
                    }),
                    referenceImageUrls: [],
                    tags: ["建筑摄影", "光影几何", "空间提案"],
                    preview: "天窗光束切割明暗几何 · 静谧空间秩序",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "4:3",
                },
                {
                    id: "peboz-spc-02",
                    title: "单色旗舰零售展厅 · 宽画幅陈列",
                    prompt: "高端旗舰零售空间室内摄影，哑光白墙与浅灰水磨石地面，线性隐藏灯带照明，三座极简几何石材展台有序排列，16:9 建筑立面水平构图",
                    description: "适用于线下快闪店、品牌旗舰店与展陈方案渲染。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 1120,
                        height: 630,
                        tone: "light",
                        eyebrow: "PEBOZ · RETAIL SPACE",
                        title: "旗舰零售空间陈列",
                        spec: "16:9 · 2K · LINEAR LIGHT",
                        motif: "showroom",
                    }),
                    referenceImageUrls: [],
                    tags: ["零售空间", "展陈设计", "宽画幅"],
                    preview: "线性隐藏灯带与几何展台 · 旗舰展陈提案",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "16:9",
                },
                {
                    id: "peboz-spc-03",
                    title: "暮色玻璃幕墙 · 企业总部建筑立面",
                    prompt: "现代企业总部大楼黄昏建筑外观摄影，冷灰玻璃幕墙网格反射深沉暮色天空，局部办公区透出克制中性白光，精致建筑线条，高端年报封面质感",
                    description: "适用于企业年报封面、品牌形象册与对外发布会背景。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 750,
                        height: 1000,
                        tone: "obsidian",
                        eyebrow: "PEBOZ · CORPORATE",
                        title: "暮色玻璃幕墙立面",
                        spec: "3:4 · 4K · TWILIGHT",
                        motif: "facade",
                    }),
                    referenceImageUrls: [],
                    tags: ["企业年报", "建筑外观", "暮色"],
                    preview: "冷灰玻璃幕墙网格 · 企业年报封面质感",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "3:4",
                },
            ],
        },
        {
            id: "peboz-pack-motion",
            name: "商业视觉与短片",
            items: [
                {
                    id: "peboz-mtn-01",
                    title: "年度新品发布会 · 暗调聚光主视觉 KV",
                    prompt: "科技品牌年度发布会主视觉背景，深炭黑空间中一束精准垂直顶光照亮半透明光学棱镜，克制黑白灰影调，右侧预留大面积标题排版留白，16:9 4K",
                    description: "适用于发布会大屏、官网 Hero Banner 与宣发主视觉。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 1120,
                        height: 630,
                        tone: "dark",
                        eyebrow: "PEBOZ · KEYNOTE KV",
                        title: "新品发布会暗调主视觉",
                        spec: "16:9 · 4K · SPOTLIGHT",
                        motif: "keynote",
                    }),
                    referenceImageUrls: [],
                    tags: ["发布会KV", "暗调聚光", "排版留白"],
                    preview: "深炭黑垂直顶光与光学棱镜 · 大屏主视觉",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "16:9",
                },
                {
                    id: "peboz-mtn-02",
                    title: "5 秒产品微距推镜 · 商业短片分镜",
                    prompt: "5 秒商业广告短片镜头：极慢匀速轨道前推，镜头滑过深色拉丝金属机身边缘，柔光灯带在表面缓缓流动，电影级 24fps 质感，克制高级单色调",
                    description: "搭配 Seedance 2.0 Pro 1080p 使用，用于商品详情页与发布会暖场片。",
                    coverUrl: buildStudioArtworkUrl({
                        width: 1120,
                        height: 630,
                        tone: "obsidian",
                        eyebrow: "PEBOZ · MOTION 1080P",
                        title: "5 秒产品微距推镜短片",
                        spec: "16:9 · 1080P · 5S DOLLY",
                        motif: "cinema",
                    }),
                    referenceImageUrls: [],
                    tags: ["视频分镜", "推镜运镜", "1080p"],
                    preview: "极慢匀速轨道前推 · 商业短片 1080p",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    author: "PEBOZ 视觉规范",
                    imageSize: "16:9",
                },
            ],
        },
    ];
}

function makePackDataUrl(items: RawPrompt[]): string {
    return `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(items))}`;
}

/**
 * 将 PEBOZ Studio 企业视觉模板库注入上游提示词源，并停用开源社区默认杂乱源：
 * - 零外链图片，彻底消除 linux.do 等第三方防盗链报错
 * - 首页「企业视觉模板库」、/prompts 与创作页提示词选择器自动同步生效
 */
export async function syncPebozPromptLibrary(): Promise<void> {
    const packs = buildPromptPacks();
    const pebozSources: PromptSource[] = packs.map((pack) => ({
        id: pack.id,
        name: pack.name,
        url: makePackDataUrl(pack.items),
        homepage: "",
        enabled: true,
        builtIn: false,
    }));

    const store = usePromptSourceStore.getState();
    const alreadySeeded = (() => {
        try {
            return localStorage.getItem(PEBOZ_PROMPTS_VERSION_KEY) === PEBOZ_PROMPTS_VERSION;
        } catch {
            return false;
        }
    })();

    const pebozIds = new Set(pebozSources.map((s) => s.id));
    const currentSources = store.sources;
    const needsUpdate =
        !alreadySeeded ||
        !pebozSources.every((src) => currentSources.some((cur) => cur.id === src.id));

    if (needsUpdate) {
        const preserved = currentSources
            .filter((src) => !pebozIds.has(src.id))
            .map((src) => (src.builtIn ? { ...src, enabled: false } : src));
        store.saveConfig({
            sources: [...pebozSources, ...preserved],
            schedule: store.schedule,
        });
        try {
            localStorage.setItem(PEBOZ_PROMPTS_VERSION_KEY, PEBOZ_PROMPTS_VERSION);
        } catch {
            // 忽略隐私模式限制
        }
    }

    // 预写入 prompt_cache，确保首次打开首页与提示词中心 0ms 渲染且零网络请求
    const farFuture = Date.now() + 365 * 86_400_000;
    const isoNow = new Date().toISOString();
    await browserStorageTransaction([browserStores.promptCache], "readwrite", async (tx) => {
        const objectStore = tx.objectStore(browserStores.promptCache);
        for (const pack of packs) {
            const source = pebozSources.find((s) => s.id === pack.id)!;
            const signature = JSON.stringify([source.name, source.url, source.homepage]);
            const cached = {
                sourceId: source.id,
                items: pack.items.map((item) => ({
                    ...item,
                    sourceId: source.id,
                    category: source.name,
                    githubUrl: "",
                })),
                count: pack.items.length,
                lastSuccessAt: isoNow,
                fetchedAt: farFuture,
                lastError: "",
                signature,
            };
            await readIDBRequest(objectStore.put(cached, `prompt-source:${source.id}`));
        }
    }).catch(() => undefined);
}
