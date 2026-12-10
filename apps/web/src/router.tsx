import { PluginPageView } from "@infinite-canvas/workbench/components/plugins/plugin-contributions";
import { createBrowserRouter, Outlet } from "react-router-dom";

import {
    AdminPage,
    EnterpriseShell,
    InvitePage,
    TasksPage,
    TeamPage,
    WalletPage,
} from "@peboz/enterprise-ui";
import { AnalyticsTracker } from "@/components/layout/analytics-tracker";
import { PebozCreateRoute } from "@/pages/peboz-create-route";
import { PebozHomePage } from "@/pages/peboz-home-page";
import UserLayout from "@infinite-canvas/workbench/layouts/user-layout";
import AssetsPage from "@infinite-canvas/workbench/pages/assets";
import CanvasPage from "@infinite-canvas/workbench/pages/canvas";
import CanvasProjectPage from "@infinite-canvas/workbench/pages/canvas/project";
import CreateHistoryPage from "@infinite-canvas/workbench/pages/create/history";
import NotFound from "@infinite-canvas/workbench/pages/not-found";
import PromptsPage from "@infinite-canvas/workbench/pages/prompts";

export const router = createBrowserRouter([
    {
        element: (
            <EnterpriseShell>
                <UserLayout>
                    <AnalyticsTracker />
                    <Outlet />
                </UserLayout>
            </EnterpriseShell>
        ),
        children: [
            { path: "/extensions/:pageId", element: <PluginPageView /> },
            { path: "/", element: <PebozHomePage /> },
            { path: "/create/history", element: <CreateHistoryPage /> },
            { path: "/create", element: <PebozCreateRoute /> },
            { path: "/assets", element: <AssetsPage /> },
            { path: "/prompts", element: <PromptsPage /> },
            { path: "/canvas", element: <CanvasPage /> },
            { path: "/canvas/:id", element: <CanvasProjectPage /> },
            { path: "/tasks", element: <TasksPage /> },
            { path: "/wallet", element: <WalletPage /> },
            { path: "/team", element: <TeamPage /> },
            { path: "/admin", element: <AdminPage /> },
            { path: "/invite/:token", element: <InvitePage /> },
            { path: "*", element: <NotFound /> },
        ],
    },
]);
