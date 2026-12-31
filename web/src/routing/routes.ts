export type Route =
	| { kind: "root" }
	| { kind: "login" }
	| { kind: "tenants" }
	| { kind: "tenantCreate" }
	| { kind: "invitationAccept"; token: string | null }
	| { kind: "profile" }
	| { kind: "logout" }
	| { kind: "tenantDashboard"; tenantId: string }
	| { kind: "tenantUsers"; tenantId: string }
	| { kind: "tenantUserImport"; tenantId: string }
	| { kind: "tenantOrganizations"; tenantId: string }
	| { kind: "tenantOrganizationImport"; tenantId: string }
	| { kind: "tenantInvitations"; tenantId: string }
	| { kind: "tenantRoles"; tenantId: string }
	| { kind: "tenantRoleDetail"; tenantId: string; roleId: string }
	| { kind: "tenantSettings"; tenantId: string }
	| { kind: "notFound" };

const normalizePath = (pathname: string): string => {
	const trimmed = pathname.replace(/\/+$/, "");
	return trimmed === "" ? "/" : trimmed;
};

const decodeSegment = (segment: string): string | null => {
	try {
		return decodeURIComponent(segment);
	} catch {
		return null;
	}
};

export const parseRoute = (pathname: string, search: string): Route => {
	const path = normalizePath(pathname);
	if (path === "/") {
		return { kind: "root" };
	}
	if (path === "/login") {
		return { kind: "login" };
	}
	if (path === "/tenants") {
		return { kind: "tenants" };
	}
	if (path === "/tenants/new") {
		return { kind: "tenantCreate" };
	}
	if (path === "/profile") {
		return { kind: "profile" };
	}
	if (path === "/logout") {
		return { kind: "logout" };
	}
	if (path === "/invitations/accept") {
		const token = new URLSearchParams(search).get("token");
		return { kind: "invitationAccept", token: token === "" ? null : token };
	}
	const tenantMatch = /^\/tenants\/([^/]+)$/.exec(path);
	if (tenantMatch !== null) {
		const tenantId = decodeSegment(tenantMatch[1] ?? "");
		if (tenantId !== null) {
			return { kind: "tenantDashboard", tenantId };
		}
	}
	const tenantSectionMatch = /^\/tenants\/([^/]+)\/(.+)$/.exec(path);
	if (tenantSectionMatch !== null) {
		const tenantId = decodeSegment(tenantSectionMatch[1] ?? "");
		if (tenantId !== null) {
			const section = parseUserAndRoleSection(
				tenantId,
				tenantSectionMatch[2] ?? "",
			);
			if (section !== null) {
				return section;
			}
		}
	}
	return { kind: "notFound" };
};

/** The paths of the user, organization, invitation, role and settings screens. */
const parseUserAndRoleSection = (
	tenantId: string,
	section: string,
): Route | null => {
	switch (section) {
		case "users":
			return { kind: "tenantUsers", tenantId };
		case "users/imports/new":
			return { kind: "tenantUserImport", tenantId };
		case "organizations":
			return { kind: "tenantOrganizations", tenantId };
		case "organizations/imports/new":
			return { kind: "tenantOrganizationImport", tenantId };
		case "invitations":
			return { kind: "tenantInvitations", tenantId };
		case "roles":
			return { kind: "tenantRoles", tenantId };
		case "settings":
			return { kind: "tenantSettings", tenantId };
		default: {
			const roleMatch = /^roles\/([^/]+)$/.exec(section);
			const roleId =
				roleMatch === null ? null : decodeSegment(roleMatch[1] ?? "");
			return roleId === null
				? null
				: { kind: "tenantRoleDetail", tenantId, roleId };
		}
	}
};

export const routePaths = {
	login: (): string => "/login",
	tenants: (): string => "/tenants",
	tenantCreate: (): string => "/tenants/new",
	profile: (): string => "/profile",
	logout: (): string => "/logout",
	invitationAccept: (token: string): string =>
		`/invitations/accept?token=${encodeURIComponent(token)}`,
	tenantDashboard: (tenantId: string): string =>
		`/tenants/${encodeURIComponent(tenantId)}`,
	tenantSection: (tenantId: string, section: string): string =>
		`/tenants/${encodeURIComponent(tenantId)}/${section}`,
};
