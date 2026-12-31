export type PermissionCode =
	| "style_guide"
	| "media"
	| "clip_subtitle"
	| "export"
	| "user_invitation"
	| "role_permission"
	| "tenant_setting";

export type PermissionOperation =
	| "view"
	| "create"
	| "edit"
	| "delete"
	| "register"
	| "check"
	| "execute"
	| "import"
	| "invite"
	| "suspend";

export type VisibleScope = "tenant" | "organization" | "own";

export type PermissionDefinition = {
	code: PermissionCode;
	operations: readonly PermissionOperation[];
	visibleScopes: readonly VisibleScope[];
};

const dataScopes: readonly VisibleScope[] = ["tenant", "organization", "own"];
const organizationScopes: readonly VisibleScope[] = ["tenant", "organization"];
const tenantScopes: readonly VisibleScope[] = ["tenant"];

export const permissionDefinitions: Readonly<
	Record<PermissionCode, PermissionDefinition>
> = {
	style_guide: {
		code: "style_guide",
		operations: ["view", "create", "edit", "delete"],
		visibleScopes: dataScopes,
	},
	media: {
		code: "media",
		operations: ["view", "register", "delete"],
		visibleScopes: dataScopes,
	},
	clip_subtitle: {
		code: "clip_subtitle",
		operations: ["view", "edit", "check"],
		visibleScopes: dataScopes,
	},
	export: {
		code: "export",
		operations: ["view", "execute"],
		visibleScopes: dataScopes,
	},
	user_invitation: {
		code: "user_invitation",
		operations: ["view", "import", "invite", "suspend"],
		visibleScopes: organizationScopes,
	},
	role_permission: {
		code: "role_permission",
		operations: ["view", "create", "edit", "delete"],
		visibleScopes: tenantScopes,
	},
	tenant_setting: {
		code: "tenant_setting",
		operations: ["view", "edit"],
		visibleScopes: tenantScopes,
	},
};

export const permissionCodes: readonly PermissionCode[] = Object.keys(
	permissionDefinitions,
) as PermissionCode[];
