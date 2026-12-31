export type RoleKind = "superAdmin" | "owner" | "custom";

export type Role = {
	id: string;
	tenantId: string | null;
	name: string;
	kind: RoleKind;
};

export const isRoleEditable = (role: Role): boolean => role.kind === "custom";
