import type {
	PermissionCode,
	PermissionOperation,
} from "../../../src/domain/entity/permission";

export type SessionUser = {
	id: string;
	name: string;
	email: string;
	displayLanguage: "ja" | "en";
	accountKind: "member" | "superAdmin";
};

export type SessionTenant = {
	id: string;
	name: string;
};

export type GrantedPermission = {
	permissionCode: PermissionCode;
	operations: ReadonlyArray<PermissionOperation>;
};

export type SessionState = {
	user: SessionUser;
	tenant: SessionTenant | null;
	grantedPermissions: ReadonlyArray<GrantedPermission>;
};

export const hasViewPermission = (
	session: SessionState,
	permissionCode: PermissionCode,
): boolean =>
	session.grantedPermissions.some(
		(granted) =>
			granted.permissionCode === permissionCode &&
			granted.operations.includes("view"),
	);

export const isSuperAdmin = (session: SessionState): boolean =>
	session.user.accountKind === "superAdmin";

export const canOperate = (
	session: SessionState,
	permissionCode: PermissionCode,
	operation: PermissionOperation,
): boolean =>
	isSuperAdmin(session) ||
	session.grantedPermissions.some(
		(granted) =>
			granted.permissionCode === permissionCode &&
			granted.operations.includes(operation),
	);
