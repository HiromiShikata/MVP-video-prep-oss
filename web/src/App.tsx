import { useEffect, type ReactNode } from "react";
import { PRODUCT_NAME } from "../../src/domain/product";
import { AppShellScreen } from "./screens/app-shell";
import { ClipCandidatesScreen } from "./screens/clip-candidates";
import { ClipChecksScreen } from "./screens/clip-checks";
import { ClipSubtitlesScreen } from "./screens/clip-subtitles";
import { DashboardScreen } from "./screens/dashboard";
import { ExportsScreen } from "./screens/exports";
import { InvitationAcceptScreen } from "./screens/invitation-accept";
import { LoginScreen } from "./screens/login";
import { ProfileScreen } from "./screens/profile";
import { ReferenceVideoRegistrationScreen } from "./screens/reference-video-registration";
import { SourceMediaRegistrationScreen } from "./screens/source-media-registration";
import { SourceMediaScreen } from "./screens/source-media";
import { StyleGuideDetailScreen } from "./screens/style-guide-detail";
import { StyleGuideEditScreen } from "./screens/style-guide-edit";
import { StyleGuidesScreen } from "./screens/style-guides";
import { TenantCreateScreen } from "./screens/tenant-create";
import { TenantsScreen } from "./screens/tenants";
import { InvitationsScreen } from "./screens/invitations";
import { OrganizationsScreen } from "./screens/organizations";
import { RoleDetailScreen } from "./screens/role-detail";
import { RolesScreen } from "./screens/roles";
import { TenantSettingsScreen } from "./screens/tenant-settings";
import { UserImportScreen } from "./screens/user-imports";
import { UsersScreen } from "./screens/users";
import { homePath, decideRouteDecision } from "./routing/redirect";
import {
	internalLinkPath,
	navigateTo,
	useLocation,
} from "./routing/useLocation";
import { parseRoute, routePaths } from "./routing/routes";
import { buildNavigationItems } from "./routing/navigation";
import { ErrorState, LoadingState } from "./components/ui/StateViews";
import { useSession } from "./session/useSession";
import { canOperate, isSuperAdmin, type SessionState } from "./session/session";
import { ForbiddenState } from "./components/ui/ForbiddenState";
import type { SessionLoadState } from "./session/sessionLoadState";

/** The user menu; a SuperAdmin also reaches the tenant list from it. */
const userMenuItemsFor = (session: SessionState) => [
	{ key: "profile", label: "プロフィール", href: routePaths.profile() },
	...(isSuperAdmin(session)
		? [{ key: "tenants", label: "テナント一覧", href: routePaths.tenants() }]
		: []),
	{ key: "logout", label: "ログアウト", href: routePaths.logout() },
];

const handleLinkClick = (event: globalThis.MouseEvent) => {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	) {
		return;
	}
	const target =
		event.target instanceof Element ? event.target.closest("a") : null;
	if (target === null) {
		return;
	}
	const path = internalLinkPath(target);
	if (path !== null) {
		event.preventDefault();
		navigateTo(path);
	}
};

/** The tenant named in the URL, or null for a page outside any tenant. */
const tenantIdOfPath = (pathname: string): string | null => {
	const route = parseRoute(pathname, "");
	return "tenantId" in route ? route.tenantId : null;
};

const withShell = (
	session: SessionState,
	pathname: string,
	children: ReactNode,
): ReactNode => (
	<AppShellScreen
		productName={PRODUCT_NAME}
		navigationItems={buildNavigationItems(
			session,
			pathname,
			tenantIdOfPath(pathname),
		)}
		tenantName={session.tenant?.name ?? null}
		tenantsHref={isSuperAdmin(session) ? routePaths.tenants() : null}
		isSuperAdmin={isSuperAdmin(session)}
		userName={session.user.name}
		userMenuItems={userMenuItemsFor(session)}
	>
		{children}
	</AppShellScreen>
);

const renderSignedIn = (
	state: Extract<SessionLoadState, { status: "signedIn" }>,
	route: ReturnType<typeof parseRoute>,
	pathname: string,
	onRefresh: () => void,
): ReactNode => {
	const { session } = state;
	switch (route.kind) {
		case "tenants":
			return withShell(session, pathname, <TenantsScreen />);
		case "tenantCreate":
			return withShell(session, pathname, <TenantCreateScreen />);
		case "tenantDashboard":
			return withShell(
				session,
				pathname,
				<DashboardScreen tenantId={route.tenantId} />,
			);
		case "tenantUsers":
			return withShell(
				session,
				pathname,
				<UsersScreen tenantId={route.tenantId} session={session} />,
			);
		case "tenantUserImport":
			return withShell(
				session,
				pathname,
				<UserImportScreen
					tenantId={route.tenantId}
					kind="users"
					session={session}
				/>,
			);
		case "tenantOrganizations":
			return withShell(
				session,
				pathname,
				<OrganizationsScreen tenantId={route.tenantId} session={session} />,
			);
		case "tenantOrganizationImport":
			return withShell(
				session,
				pathname,
				<UserImportScreen
					tenantId={route.tenantId}
					kind="organizations"
					session={session}
				/>,
			);
		case "tenantInvitations":
			return withShell(
				session,
				pathname,
				<InvitationsScreen tenantId={route.tenantId} session={session} />,
			);
		case "tenantRoles":
			return withShell(
				session,
				pathname,
				<RolesScreen tenantId={route.tenantId} session={session} />,
			);
		case "tenantRoleDetail":
			return withShell(
				session,
				pathname,
				<RoleDetailScreen
					tenantId={route.tenantId}
					roleId={route.roleId}
					session={session}
				/>,
			);
		case "tenantSettings":
			return withShell(
				session,
				pathname,
				<TenantSettingsScreen tenantId={route.tenantId} session={session} />,
			);
		case "clipCandidates":
			return withShell(
				session,
				pathname,
				<ClipCandidatesScreen
					tenantId={route.tenantId}
					sourceMediaId={route.sourceMediaId}
					session={session}
				/>,
			);
		case "clipSubtitles":
			return withShell(
				session,
				pathname,
				<ClipSubtitlesScreen
					tenantId={route.tenantId}
					clipCandidateId={route.clipCandidateId}
					session={session}
				/>,
			);
		case "clipChecks":
			return withShell(
				session,
				pathname,
				<ClipChecksScreen
					tenantId={route.tenantId}
					clipCandidateId={route.clipCandidateId}
					session={session}
				/>,
			);
		case "sourceMedia":
			return withShell(
				session,
				pathname,
				<SourceMediaScreen tenantId={route.tenantId} session={session} />,
			);
		case "sourceMediaNew":
			return withShell(
				session,
				pathname,
				canOperate(session, "media", "register") ? (
					<SourceMediaRegistrationScreen tenantId={route.tenantId} />
				) : (
					<ForbiddenState title="この画面を使う権限がありません" />
				),
			);
		case "styleGuides":
			return withShell(
				session,
				pathname,
				<StyleGuidesScreen tenantId={route.tenantId} session={session} />,
			);
		case "styleGuideDetail":
			return withShell(
				session,
				pathname,
				<StyleGuideDetailScreen
					tenantId={route.tenantId}
					styleGuideId={route.styleGuideId}
					tab={route.tab}
					session={session}
				/>,
			);
		case "styleGuideEdit":
			return withShell(
				session,
				pathname,
				canOperate(session, "style_guide", "edit") ? (
					<StyleGuideEditScreen
						tenantId={route.tenantId}
						styleGuideId={route.styleGuideId}
						session={session}
					/>
				) : (
					<ForbiddenState title="この画面を使う権限がありません" />
				),
			);
		case "referenceVideoNew":
			return withShell(
				session,
				pathname,
				canOperate(session, "style_guide", "edit") ? (
					<ReferenceVideoRegistrationScreen
						tenantId={route.tenantId}
						styleGuideId={route.styleGuideId}
						session={session}
					/>
				) : (
					<ForbiddenState title="この画面を使う権限がありません" />
				),
			);
		case "exports":
			return withShell(
				session,
				pathname,
				<ExportsScreen tenantId={route.tenantId} session={session} />,
			);
		case "profile":
			return withShell(
				session,
				pathname,
				<ProfileScreen session={session} onSaved={onRefresh} />,
			);
		default:
			return withShell(
				session,
				pathname,
				<p className="text-base">ページが見つかりません。</p>,
			);
	}
};

export function App() {
	const location = useLocation();
	const sessionController = useSession();
	const { state, refresh, setSession, signOut } = sessionController;
	const route = parseRoute(location.pathname, location.search);
	const decision = decideRouteDecision(route, state);
	const redirectPath = decision.kind === "redirect" ? decision.path : null;
	const isLogout = route.kind === "logout";

	useEffect(() => {
		if (redirectPath !== null) {
			navigateTo(redirectPath, "replace");
		}
	}, [redirectPath]);

	useEffect(() => {
		document.addEventListener("click", handleLinkClick);
		return () => document.removeEventListener("click", handleLinkClick);
	}, []);

	useEffect(() => {
		if (!isLogout) {
			return;
		}
		signOut().finally(() => navigateTo(routePaths.login(), "replace"));
	}, [isLogout, signOut]);

	const content = (() => {
		if (redirectPath !== null || isLogout) {
			return <LoadingState />;
		}
		if (state.status === "failed") {
			return <ErrorState message={state.message} onRetry={refresh} />;
		}
		if (route.kind === "login") {
			return <LoginScreen onSignedIn={setSession} />;
		}
		if (route.kind === "invitationAccept") {
			return (
				<InvitationAcceptScreen
					token={route.token}
					onAccepted={(session) => {
						setSession(session);
						navigateTo(homePath({ status: "signedIn", session }));
					}}
				/>
			);
		}
		if (state.status === "loading" || state.status === "signedOut") {
			return <LoadingState />;
		}
		return renderSignedIn(state, route, location.pathname, refresh);
	})();

	return <>{content}</>;
}
