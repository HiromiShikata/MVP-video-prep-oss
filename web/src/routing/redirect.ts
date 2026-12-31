import type { SessionLoadState } from "../session/sessionLoadState";
import { routePaths, type Route } from "./routes";

export type RouteDecision =
	{ kind: "render" } | { kind: "redirect"; path: string };

type SignedInState = Extract<SessionLoadState, { status: "signedIn" }>;

/** The screen a signed-in user lands on: the tenant list for a SuperAdmin. */
export const homePath = (state: SignedInState): string => {
	if (state.session.user.accountKind === "superAdmin") {
		return routePaths.tenants();
	}
	if (state.session.tenant !== null) {
		return routePaths.tenantDashboard(state.session.tenant.id);
	}
	return routePaths.login();
};

/**
 * Decides whether a route renders or is replaced by another route. Protected
 * screens need a signed-in user; the tenant list and tenant creation need a
 * SuperAdmin.
 */
export const decideRouteDecision = (
	route: Route,
	state: SessionLoadState,
): RouteDecision => {
	switch (route.kind) {
		case "root":
			if (state.status === "signedIn") {
				return { kind: "redirect", path: homePath(state) };
			}
			return state.status === "signedOut"
				? { kind: "redirect", path: routePaths.login() }
				: { kind: "render" };
		case "login":
			return state.status === "signedIn"
				? { kind: "redirect", path: homePath(state) }
				: { kind: "render" };
		case "invitationAccept":
		case "logout":
		case "notFound":
			return { kind: "render" };
		case "tenants":
		case "tenantCreate":
			if (state.status === "signedOut") {
				return { kind: "redirect", path: routePaths.login() };
			}
			if (
				state.status === "signedIn" &&
				state.session.user.accountKind !== "superAdmin"
			) {
				return { kind: "redirect", path: homePath(state) };
			}
			return { kind: "render" };
		case "tenantDashboard":
		case "tenantUsers":
		case "tenantUserImport":
		case "tenantOrganizations":
		case "tenantOrganizationImport":
		case "tenantInvitations":
		case "tenantRoles":
		case "tenantRoleDetail":
		case "tenantSettings":
		case "clipCandidates":
		case "clipSubtitles":
		case "clipChecks":
		case "exports":
		case "sourceMedia":
		case "sourceMediaNew":
		case "styleGuides":
		case "styleGuideDetail":
		case "styleGuideEdit":
		case "referenceVideoNew":
		case "profile":
			return state.status === "signedOut"
				? { kind: "redirect", path: routePaths.login() }
				: { kind: "render" };
	}
};
