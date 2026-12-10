import {
    FileText,
    Images,
    ListChecks,
    Maximize2,
    MessageSquare,
    ShieldCheck,
    Users,
    Wallet,
} from "lucide-react";

export const navigationTools = [
    {
        slug: "canvas",
        label: "画布",
        icon: Maximize2,
    },
    {
        slug: "create",
        label: "创作",
        icon: MessageSquare,
    },
    {
        slug: "assets",
        label: "资产",
        icon: Images,
    },
    {
        slug: "prompts",
        label: "素材",
        icon: FileText,
    },
    {
        slug: "tasks",
        label: "任务",
        icon: ListChecks,
    },
    {
        slug: "wallet",
        label: "钱包",
        icon: Wallet,
    },
    {
        slug: "team",
        label: "团队",
        icon: Users,
    },
    {
        slug: "admin",
        label: "管理",
        icon: ShieldCheck,
    },
] as const;
