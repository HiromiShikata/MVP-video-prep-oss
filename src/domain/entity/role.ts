export type RoleKind = "superAdmin" | "owner" | "custom";

export type Role = {
	id: string;
	tenantId: string | null;
	name: string;
	kind: RoleKind;
	memberCount?: number;
};

export const isRoleEditable = (role: Role): boolean => role.kind === "custom";
