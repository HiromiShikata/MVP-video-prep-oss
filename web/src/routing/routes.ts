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
	| { kind: "clipCandidates"; tenantId: string; sourceMediaId: string }
	| { kind: "clipSubtitles"; tenantId: string; clipCandidateId: string }
	| { kind: "clipChecks"; tenantId: string; clipCandidateId: string }
	| { kind: "exports"; tenantId: string }
	| { kind: "sourceMedia"; tenantId: string }
	| { kind: "sourceMediaNew"; tenantId: string }
	| { kind: "styleGuides"; tenantId: string }
	| {
			kind: "styleGuideDetail";
			tenantId: string;
			styleGuideId: string;
			tab: "rules" | "reference-videos";
	  }
	| { kind: "styleGuideEdit"; tenantId: string; styleGuideId: string }
	| { kind: "referenceVideoNew"; tenantId: string; styleGuideId: string }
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
	const clipCandidatesMatch =
		/^\/tenants\/([^/]+)\/source-media\/([^/]+)\/clip-candidates$/.exec(path);
	if (clipCandidatesMatch !== null) {
		const tenantId = decodeSegment(clipCandidatesMatch[1] ?? "");
		const sourceMediaId = decodeSegment(clipCandidatesMatch[2] ?? "");
		if (tenantId !== null && sourceMediaId !== null) {
			return { kind: "clipCandidates", tenantId, sourceMediaId };
		}
	}
	const clipSubtitlesMatch =
		/^\/tenants\/([^/]+)\/clip-candidates\/([^/]+)\/(subtitles|checks)$/.exec(
			path,
		);
	if (clipSubtitlesMatch !== null) {
		const tenantId = decodeSegment(clipSubtitlesMatch[1] ?? "");
		const clipCandidateId = decodeSegment(clipSubtitlesMatch[2] ?? "");
		if (tenantId !== null && clipCandidateId !== null) {
			return clipSubtitlesMatch[3] === "subtitles"
				? { kind: "clipSubtitles", tenantId, clipCandidateId }
				: { kind: "clipChecks", tenantId, clipCandidateId };
		}
	}
	const exportsMatch = /^\/tenants\/([^/]+)\/exports$/.exec(path);
	if (exportsMatch !== null) {
		const tenantId = decodeSegment(exportsMatch[1] ?? "");
		if (tenantId !== null) {
			return { kind: "exports", tenantId };
		}
	}
	const tenantSectionMatch = /^\/tenants\/([^/]+)\/(.+)$/.exec(path);
	if (tenantSectionMatch !== null) {
		const tenantId = decodeSegment(tenantSectionMatch[1] ?? "");
		if (tenantId !== null) {
			const section = parseUserAndRoleSection(
				tenantId,
				tenantSectionMatch[2] ?? "",
				search,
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
	search: string,
): Route | null => {
	switch (section) {
		case "source-media":
			return { kind: "sourceMedia", tenantId };
		case "source-media/new":
			return { kind: "sourceMediaNew", tenantId };
		case "style-guides":
			return { kind: "styleGuides", tenantId };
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
			const guideMatch =
				/^style-guides\/([^/]+)(\/edit|\/reference-videos\/new)?$/.exec(
					section,
				);
			if (guideMatch !== null) {
				const styleGuideId = decodeSegment(guideMatch[1] ?? "");
				if (styleGuideId === null) {
					return null;
				}
				if (guideMatch[2] === "/edit") {
					return { kind: "styleGuideEdit", tenantId, styleGuideId };
				}
				if (guideMatch[2] === "/reference-videos/new") {
					return { kind: "referenceVideoNew", tenantId, styleGuideId };
				}
				const tab =
					new URLSearchParams(search).get("tab") === "reference-videos"
						? "reference-videos"
						: "rules";
				return { kind: "styleGuideDetail", tenantId, styleGuideId, tab };
			}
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
	clipCandidates: (tenantId: string, sourceMediaId: string): string =>
		`/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}/clip-candidates`,
	clipSubtitles: (tenantId: string, clipCandidateId: string): string =>
		`/tenants/${encodeURIComponent(tenantId)}/clip-candidates/${encodeURIComponent(clipCandidateId)}/subtitles`,
	clipChecks: (tenantId: string, clipCandidateId: string): string =>
		`/tenants/${encodeURIComponent(tenantId)}/clip-candidates/${encodeURIComponent(clipCandidateId)}/checks`,
};
