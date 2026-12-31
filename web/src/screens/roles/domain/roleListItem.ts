import type { RoleRecord, TenantUserRecord } from "../../../api/tenantRecords";

/** One role of the tenant as listed on the roles screen. */
export type RoleListItem = {
	id: string;
	name: string;
	kind: RoleRecord["kind"];
	/** The number of members, or null when the members cannot be read. */
	memberCount: number | null;
};

/** The API keeps no member count, so it is counted from the members' roles. */
export const roleListItemsOf = (
	roles: ReadonlyArray<RoleRecord>,
	users: ReadonlyArray<TenantUserRecord> | null,
): ReadonlyArray<RoleListItem> =>
	roles.map((role) => ({
		id: role.id,
		name: role.name,
		kind: role.kind,
		memberCount:
			users === null
				? null
				: users.filter((user) => user.roleIds.includes(role.id)).length,
	}));

/** The owner role is fixed; a role the owner creates is custom. */
export const roleKindLabel = (kind: RoleRecord["kind"]): string =>
	kind === "custom" ? "作成" : "固定";

export const ROLE_NAME_REQUIRED_MESSAGE = "ロールの名前を入力してください。";
export const ROLE_NAME_TOO_LONG_MESSAGE =
	"ロールの名前は 100 文字以内にしてください。";

const maxRoleNameLength = 100;

/** Returns the message for a role name that cannot be saved, or null. */
export const validateRoleName = (name: string): string | null => {
	if (name.trim() === "") {
		return ROLE_NAME_REQUIRED_MESSAGE;
	}
	return name.trim().length > maxRoleNameLength
		? ROLE_NAME_TOO_LONG_MESSAGE
		: null;
};
