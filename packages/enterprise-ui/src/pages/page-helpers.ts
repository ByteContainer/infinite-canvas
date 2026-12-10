import type {
    ChannelProviderType,
    LedgerEntryType,
    ModelModality,
    TaskStatus,
    UserStatus,
    WorkspaceRole,
} from "../api/types";

export function formatShortTime(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatLedgerTypeLabel(type: LedgerEntryType): string {
    switch (type) {
        case "topup":
            return "管理员充值";
        case "trial_grant":
            return "试用额度赠送";
        case "reserve":
            return "任务预留冻结";
        case "settle":
            return "任务实际结算";
        case "release":
            return "预留差额退回";
        case "refund":
            return "任务失败退款";
        case "adjust":
            return "人工对账调账";
    }
}

export function formatTaskStatusLabel(status: TaskStatus): string {
    switch (status) {
        case "queued":
            return "排队中";
        case "running":
            return "生成中";
        case "succeeded":
            return "已完成";
        case "failed":
            return "已失败";
        case "needs_reconcile":
            return "待人工对账";
        case "cancelled":
            return "已取消";
    }
}

export function getTaskStatusToneClass(status: TaskStatus): string {
    switch (status) {
        case "succeeded":
            return "text-[var(--peboz-ok)]";
        case "needs_reconcile":
            return "text-[var(--peboz-warn)] font-medium";
        case "failed":
            return "text-[var(--peboz-danger)]";
        case "queued":
        case "running":
            return "text-[var(--peboz-ink)]";
        case "cancelled":
            return "text-[var(--peboz-muted)]";
    }
}

export function formatWorkspaceRoleLabel(role: WorkspaceRole): string {
    switch (role) {
        case "owner":
            return "所有者";
        case "admin":
            return "管理员";
        case "member":
            return "成员";
        case "viewer":
            return "只读";
    }
}

export function formatUserStatusLabel(status: UserStatus): string {
    switch (status) {
        case "active":
            return "正常";
        case "pending":
            return "待审批";
        case "disabled":
            return "已停用";
    }
}

export function formatProviderTypeLabel(type: ChannelProviderType): string {
    switch (type) {
        case "openai_compat":
            return "OpenAI 兼容";
        case "volcengine_ark":
            return "火山方舟 Ark";
        case "minimax":
            return "MiniMax";
        case "custom":
            return "自定义协议";
    }
}

export function formatModalityLabel(modality: ModelModality): string {
    switch (modality) {
        case "image":
            return "图像";
        case "video":
            return "视频";
        case "text":
            return "文本";
        case "audio":
            return "音频";
    }
}

export function formatAuditActionLabel(action: string): string {
    const map: Record<string, string> = {
        "auth.setup": "初始化管理员",
        "auth.register": "提交注册申请",
        "workspace.create": "创建工作区",
        "workspace.limits": "调整工作区月限额",
        "workspace.limits_update": "调整工作区月限额",
        "workspace.member.update": "调整成员权限与限额",
        "workspace.member_update": "调整成员权限与限额",
        "workspace.invite.create": "生成邀请链接",
        "workspace.invite_create": "生成邀请链接",
        "workspace.invite.revoke": "撤销邀请链接",
        "workspace.invite_revoke": "撤销邀请链接",
        "workspace.invite.accept": "接受邀请加入工作区",
        "workspace.invite_accept": "接受邀请加入工作区",
        "channel.create": "新增模型渠道",
        "channel.toggle": "切换渠道启停",
        "model.import": "导入上游模型",
        "model.price.update": "更新模型定价",
        "model.prices_update": "更新模型定价",
        "wallet.topup": "工作区充值",
        "task.reconcile": "人工对账结算",
        "user.status.update": "更新账号状态",
        "user.status_update": "更新账号状态",
    };
    return map[action] ?? action;
}

export function makeIdempotencyKey(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
