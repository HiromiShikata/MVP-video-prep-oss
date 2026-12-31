import { useState, type ReactNode } from "react";
import { PRODUCT_NAME } from "../../../../src/domain/product";
import {
	AppShell,
	type AppShellNavigationItem,
	type AppShellUserMenuItem,
} from "./adapter/presentation/AppShell";

const navigationItems: ReadonlyArray<AppShellNavigationItem> = [
	{ key: "dashboard", label: "ダッシュボード", href: "/", isCurrent: true },
	{
		key: "style-guides",
		label: "制作基準",
		href: "/style-guides",
		isCurrent: false,
	},
	{
		key: "source-media",
		label: "素材",
		href: "/source-media",
		isCurrent: false,
	},
	{ key: "exports", label: "書き出し", href: "/exports", isCurrent: false },
];

const userMenuItems: ReadonlyArray<AppShellUserMenuItem> = [
	{ key: "profile", label: "プロフィール", href: "/profile" },
	{ key: "logout", label: "ログアウト", href: "/logout" },
];

export function AppShellScreen({ children }: { children: ReactNode }) {
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);

	return (
		<AppShell
			productName={PRODUCT_NAME}
			navigationItems={navigationItems}
			userName="ログイン中のユーザー"
			userMenuItems={userMenuItems}
			isSidebarOpen={isSidebarOpen}
			onToggleSidebar={() => setIsSidebarOpen((current) => !current)}
		>
			{children}
		</AppShell>
	);
}
