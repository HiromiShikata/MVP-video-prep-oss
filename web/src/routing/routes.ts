export type Route =
	| { kind: "root" }
	| { kind: "login" }
	| { kind: "tenants" }
	| { kind: "tenantCreate" }
	| { kind: "invitationAccept"; token: string | null }
	| { kind: "profile" }
	| { kind: "logout" }
	| { kind: "tenantDashboard"; tenantId: string }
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
	return { kind: "notFound" };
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
