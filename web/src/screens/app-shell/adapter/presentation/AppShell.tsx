import { Menu, X } from "lucide-react";
import type { ReactNode } from "react";

export type AppShellNavigationItem = {
	key: string;
	label: string;
	href: string;
	isCurrent: boolean;
};

export type AppShellUserMenuItem = {
	key: string;
	label: string;
	href: string;
};

export type AppShellProps = {
	productName: string;
	navigationItems: ReadonlyArray<AppShellNavigationItem>;
	userName: string;
	userMenuItems: ReadonlyArray<AppShellUserMenuItem>;
	isSidebarOpen: boolean;
	onToggleSidebar: () => void;
	children: ReactNode;
};

const navigationLinkClassName = (isCurrent: boolean) =>
	`flex min-h-10 items-center rounded-md px-3 text-base ${isCurrent ? "bg-selected font-bold text-foreground" : "text-muted-foreground hover:bg-muted"}`;

export function AppShell({
	productName,
	navigationItems,
	userName,
	userMenuItems,
	isSidebarOpen,
	onToggleSidebar,
	children,
}: AppShellProps) {
	const sidebarVisibilityClassName = isSidebarOpen
		? "fixed top-14 bottom-0 left-0 z-20 flex lg:static lg:z-auto"
		: "hidden lg:flex";

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<header className="flex h-14 items-center justify-between border-b border-border bg-background px-4">
				<div className="flex items-center gap-3">
					<button
						type="button"
						aria-label={isSidebarOpen ? "メニューを閉じる" : "メニューを開く"}
						aria-expanded={isSidebarOpen}
						onClick={onToggleSidebar}
						className="inline-flex size-10 items-center justify-center rounded-md border border-border lg:hidden"
					>
						{isSidebarOpen ? (
							<X size={20} aria-hidden="true" />
						) : (
							<Menu size={20} aria-hidden="true" />
						)}
					</button>
					<span className="text-xl font-bold text-primary">{productName}</span>
				</div>
				<details className="relative">
					<summary className="flex min-h-10 cursor-pointer list-none items-center rounded-md px-3 text-base text-foreground hover:bg-muted">
						{userName}
					</summary>
					<ul className="absolute right-0 z-10 mt-2 min-w-48 rounded-md border border-border bg-background py-1 shadow-sm">
						{userMenuItems.map((item) => (
							<li key={item.key}>
								<a
									href={item.href}
									className="flex min-h-10 items-center px-4 text-base hover:bg-muted"
								>
									{item.label}
								</a>
							</li>
						))}
					</ul>
				</details>
			</header>
			<div className="flex flex-1">
				<nav
					aria-label="主要メニュー"
					className={`${sidebarVisibilityClassName} w-60 shrink-0 flex-col gap-1 border-r border-border bg-sidebar p-3`}
				>
					{navigationItems.map((item) => (
						<a
							key={item.key}
							href={item.href}
							aria-current={item.isCurrent ? "page" : undefined}
							className={navigationLinkClassName(item.isCurrent)}
						>
							{item.label}
						</a>
					))}
				</nav>
				<main className="min-w-0 flex-1 p-6">{children}</main>
			</div>
		</div>
	);
}
