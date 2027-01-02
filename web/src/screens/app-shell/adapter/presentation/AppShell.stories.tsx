import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppShell } from "./AppShell";

const meta = {
	title: "Screens/AppShell/AppShell",
	component: AppShell,
	args: {
		productName: "StyleCut",
		navigationItems: [
			{
				key: "dashboard",
				label: "ダッシュボード",
				href: "#dashboard",
				isCurrent: true,
			},
			{
				key: "style-guides",
				label: "制作基準",
				href: "#style-guides",
				isCurrent: false,
			},
			{
				key: "source-media",
				label: "素材",
				href: "#source-media",
				isCurrent: false,
			},
			{ key: "exports", label: "書き出し", href: "#exports", isCurrent: false },
		],
		tenantName: "Example Tenant",
		tenantsHref: "#tenants",
		isSuperAdmin: false,
		userName: "表示名",
		userMenuItems: [
			{ key: "profile", label: "プロフィール", href: "#profile" },
			{ key: "logout", label: "ログアウト", href: "#logout" },
		],
		isSidebarOpen: false,
		onToggleSidebar: () => undefined,
		onCloseSidebar: () => undefined,
		children: <p className="text-muted-foreground">項目がまだありません。</p>,
	},
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {
	parameters: { viewport: { defaultViewport: "desktop" } },
};

export const MobileClosed: Story = {
	parameters: { viewport: { defaultViewport: "mobile1" } },
};

export const MobileSidebarOpen: Story = {
	args: { isSidebarOpen: true },
	parameters: { viewport: { defaultViewport: "mobile1" } },
};
