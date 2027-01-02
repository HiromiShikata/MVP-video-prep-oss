import { useState, type ReactNode } from "react";
import {
	AppShell,
	type AppShellNavigationItem,
	type AppShellUserMenuItem,
} from "./adapter/presentation/AppShell";

export type AppShellScreenProps = {
	productName: string;
	navigationItems: ReadonlyArray<AppShellNavigationItem>;
	tenantName: string | null;
	tenantsHref: string | null;
	isSuperAdmin: boolean;
	userName: string;
	userMenuItems: ReadonlyArray<AppShellUserMenuItem>;
	children: ReactNode;
};

export function AppShellScreen({
	productName,
	navigationItems,
	tenantName,
	tenantsHref,
	isSuperAdmin,
	userName,
	userMenuItems,
	children,
}: AppShellScreenProps) {
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);

	return (
		<AppShell
			productName={productName}
			navigationItems={navigationItems}
			tenantName={tenantName}
			tenantsHref={tenantsHref}
			isSuperAdmin={isSuperAdmin}
			userName={userName}
			userMenuItems={userMenuItems}
			isSidebarOpen={isSidebarOpen}
			onToggleSidebar={() => setIsSidebarOpen((current) => !current)}
			onCloseSidebar={() => setIsSidebarOpen(false)}
		>
			{children}
		</AppShell>
	);
}
