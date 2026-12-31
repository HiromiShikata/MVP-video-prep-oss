import { useState, type ReactNode } from "react";
import {
	AppShell,
	type AppShellNavigationItem,
	type AppShellUserMenuItem,
} from "./adapter/presentation/AppShell";

export type AppShellScreenProps = {
	productName: string;
	navigationItems: ReadonlyArray<AppShellNavigationItem>;
	userName: string;
	userMenuItems: ReadonlyArray<AppShellUserMenuItem>;
	children: ReactNode;
};

export function AppShellScreen({
	productName,
	navigationItems,
	userName,
	userMenuItems,
	children,
}: AppShellScreenProps) {
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);

	return (
		<AppShell
			productName={productName}
			navigationItems={navigationItems}
			userName={userName}
			userMenuItems={userMenuItems}
			isSidebarOpen={isSidebarOpen}
			onToggleSidebar={() => setIsSidebarOpen((current) => !current)}
		>
			{children}
		</AppShell>
	);
}
