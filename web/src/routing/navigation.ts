import type { AppShellNavigationItem } from "../screens/app-shell/adapter/presentation/AppShell";
import { routePaths } from "./routes";
import {
	hasViewPermission,
	isSuperAdmin,
	type SessionState,
} from "../session/session";

type NavigationDefinition = {
	key: string;
	label: string;
	href: (tenantId: string) => string;
	isVisible: (session: SessionState) => boolean;
	matchesPathBelow: boolean;
};

const tenantSectionDefinitions: ReadonlyArray<NavigationDefinition> = [
	{
		key: "dashboard",
		label: "ダッシュボード",
		href: (tenantId) => routePaths.tenantDashboard(tenantId),
		isVisible: () => true,
		matchesPathBelow: false,
	},
	{
		key: "style-guides",
		label: "制作基準",
		href: (tenantId) => routePaths.tenantSection(tenantId, "style-guides"),
		isVisible: (session) => hasViewPermission(session, "style_guide"),
		matchesPathBelow: true,
	},
	{
		key: "source-media",
		label: "素材",
		href: (tenantId) => routePaths.tenantSection(tenantId, "source-media"),
		isVisible: (session) => hasViewPermission(session, "media"),
		matchesPathBelow: true,
	},
	{
		key: "exports",
		label: "書き出し",
		href: (tenantId) => routePaths.tenantSection(tenantId, "exports"),
		isVisible: (session) => hasViewPermission(session, "export"),
		matchesPathBelow: true,
	},
	{
		key: "users",
		label: "ユーザーと組織",
		href: (tenantId) => routePaths.tenantSection(tenantId, "users"),
		isVisible: (session) => hasViewPermission(session, "user_invitation"),
		matchesPathBelow: true,
	},
	{
		key: "roles",
		label: "ロールと権限",
		href: (tenantId) => routePaths.tenantSection(tenantId, "roles"),
		isVisible: (session) => hasViewPermission(session, "role_permission"),
		matchesPathBelow: true,
	},
	{
		key: "settings",
		label: "テナント設定",
		href: (tenantId) => routePaths.tenantSection(tenantId, "settings"),
		isVisible: (session) => hasViewPermission(session, "tenant_setting"),
		matchesPathBelow: true,
	},
];

const superAdminDefinition: NavigationDefinition = {
	key: "tenants",
	label: "テナント",
	href: () => routePaths.tenants(),
	isVisible: (session) => isSuperAdmin(session),
	matchesPathBelow: false,
};

const isCurrentPath = (
	definition: NavigationDefinition,
	href: string,
	currentPath: string,
): boolean =>
	currentPath === href ||
	(definition.matchesPathBelow && currentPath.startsWith(`${href}/`));

/** A source's clip pages (subtitles and checks) belong to the 素材 section. */
const isClipPathOfTenant = (tenantId: string, currentPath: string): boolean =>
	currentPath.startsWith(
		`/tenants/${encodeURIComponent(tenantId)}/clip-candidates/`,
	);

const isUsersCurrentPath = (href: string, currentPath: string): boolean =>
	currentPath === href ||
	currentPath.startsWith(`${href}/`) ||
	currentPath.endsWith("/organizations") ||
	currentPath.includes("/organizations/") ||
	currentPath.endsWith("/invitations");

/**
 * Lists the navigation items the signed-in user may open. An item appears only
 * when the user holds the view permission of the section it leads to. The
 * section items follow the tenant in the URL, and only when the session holds
 * that tenant (a SuperAdmin may open any tenant).
 */
export const buildNavigationItems = (
	session: SessionState,
	currentPath: string,
	routeTenantId: string | null = session.tenant?.id ?? null,
): ReadonlyArray<AppShellNavigationItem> => {
	const items: AppShellNavigationItem[] = [];
	if (superAdminDefinition.isVisible(session)) {
		const href = superAdminDefinition.href("");
		items.push({
			key: superAdminDefinition.key,
			label: superAdminDefinition.label,
			href,
			isCurrent: currentPath === href || currentPath === `${href}/new`,
		});
	}
	const isSectionTenant =
		routeTenantId !== null &&
		(isSuperAdmin(session) || session.tenant?.id === routeTenantId);
	const profileTenantId =
		currentPath === "/profile" ? (session.tenant?.id ?? null) : null;
	if ((routeTenantId !== null && isSectionTenant) || profileTenantId !== null) {
		const tenantId = routeTenantId ?? profileTenantId;
		if (tenantId === null) return items;
		for (const definition of tenantSectionDefinitions) {
			if (!definition.isVisible(session)) {
				continue;
			}
			const href = definition.href(tenantId);
			items.push({
				key: definition.key,
				label: definition.label,
				href,
				isCurrent:
					definition.key === "users"
						? isUsersCurrentPath(href, currentPath)
						: currentPath === "/profile"
							? false
							: isCurrentPath(definition, href, currentPath) ||
								(definition.key === "source-media" &&
									isClipPathOfTenant(tenantId, currentPath)),
			});
		}
	}
	return items;
};
