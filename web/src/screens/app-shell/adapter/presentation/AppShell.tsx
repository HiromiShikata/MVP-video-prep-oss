import {
	Building2,
	ChevronDown,
	Film,
	LogOut,
	Menu,
	ShieldCheck,
	UserRound,
	X,
	type LucideIcon,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import {
	BottomBarHeightContext,
	bottomBarSpacePx,
} from "../../../../components/ui/bottomBar";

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
	/** The tenant the user works in, or null outside any tenant. */
	tenantName: string | null;
	/** Where the tenant indicator leads, for a SuperAdmin who may switch tenants. */
	tenantsHref: string | null;
	isSuperAdmin: boolean;
	userName: string;
	userMenuItems: ReadonlyArray<AppShellUserMenuItem>;
	isSidebarOpen: boolean;
	onToggleSidebar: () => void;
	/** Closes the sidebar; used when a menu link is tapped. */
	onCloseSidebar: () => void;
	children: ReactNode;
};

/** The icon of each user menu item, by its key. */
const userMenuIcons: Record<string, LucideIcon> = {
	profile: UserRound,
	logout: LogOut,
	tenants: Building2,
};

const navigationLinkClassName = (isCurrent: boolean) =>
	`flex min-h-10 items-center rounded-md px-3 text-base ${isCurrent ? "bg-selected font-bold text-foreground" : "text-muted-foreground hover:bg-muted"}`;

export function AppShell({
	productName,
	navigationItems,
	tenantName,
	tenantsHref,
	isSuperAdmin,
	userName,
	userMenuItems,
	isSidebarOpen,
	onToggleSidebar,
	onCloseSidebar,
	children,
}: AppShellProps) {
	const [barHeight, setBarHeight] = useState(0);
	const menuButtonRef = useRef<HTMLButtonElement>(null);
	const closeMenuFromLink = () => {
		onCloseSidebar();
		menuButtonRef.current?.focus();
	};
	const sidebarVisibilityClassName = isSidebarOpen
		? "fixed top-14 bottom-0 left-0 z-20 flex lg:static lg:z-auto"
		: "hidden lg:flex";
	const tenantLabel = tenantName ?? "テナント未選択";
	const tenantClassName =
		"hidden min-h-10 items-center gap-2 rounded-md border border-border px-3 text-base text-foreground md:flex";

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4">
				<div className="flex min-w-0 items-center gap-3">
					<button
						ref={menuButtonRef}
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
					<span className="flex items-center gap-2 text-xl font-bold text-primary">
						<Film aria-hidden="true" size={20} />
						{productName}
					</span>
				</div>
				{tenantsHref === null ? (
					<span className={tenantClassName}>
						<Building2 aria-hidden="true" size={16} />
						<span className="truncate">{tenantLabel}</span>
					</span>
				) : (
					<a href={tenantsHref} className={`${tenantClassName} hover:bg-muted`}>
						<Building2 aria-hidden="true" size={16} />
						<span className="truncate">{tenantLabel}</span>
						<ChevronDown aria-hidden="true" size={16} />
						<span className="sr-only">テナントを切り替える</span>
					</a>
				)}
				<details className="relative min-w-0 shrink">
					<summary className="flex min-h-10 min-w-0 cursor-pointer list-none items-center gap-2 rounded-md px-3 text-base text-foreground hover:bg-muted">
						<UserRound aria-hidden="true" size={18} className="shrink-0" />
						<span className="min-w-0 truncate sm:max-w-40">{userName}</span>
						{isSuperAdmin ? (
							<span className="flex shrink-0 items-center gap-1 text-sm font-bold text-primary">
								<ShieldCheck aria-hidden="true" size={14} />
								<span className="sr-only sm:not-sr-only">SuperAdmin</span>
							</span>
						) : null}
					</summary>
					<ul className="absolute right-0 z-10 mt-2 min-w-48 rounded-md border border-border bg-background py-1 shadow-sm">
						{userMenuItems.map((item) => {
							const Icon = userMenuIcons[item.key];
							return (
								<li key={item.key}>
									<a
										href={item.href}
										className="flex min-h-10 items-center gap-2 px-4 text-base hover:bg-muted"
									>
										{Icon === undefined ? null : (
											<Icon aria-hidden="true" size={16} />
										)}
										{item.label}
									</a>
								</li>
							);
						})}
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
							onClick={closeMenuFromLink}
						>
							{item.label}
						</a>
					))}
				</nav>
				{/* On a phone the page action bar is fixed to the bottom; the space is its real height. */}
				<main
					className="min-w-0 flex-1 px-4 py-6"
					style={{ paddingBottom: `${bottomBarSpacePx(barHeight)}px` }}
				>
					<BottomBarHeightContext.Provider value={setBarHeight}>
						{children}
					</BottomBarHeightContext.Provider>
				</main>
			</div>
		</div>
	);
}
