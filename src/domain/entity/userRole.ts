import { type DomainResult, fail, succeed } from "../result";
import type { Role } from "./role";
import type { User } from "./user";

export type UserRole = {
	id: string;
	userId: string;
	roleId: string;
};

export type UserRoleError =
	{ reason: "not_super_admin_role" } | { reason: "not_super_admin_user" };

export const assignUserRole = (
	id: string,
	user: User,
	role: Role,
): DomainResult<UserRole, UserRoleError> => {
	if (role.kind !== "superAdmin") {
		return fail({ reason: "not_super_admin_role" });
	}
	if (user.accountKind !== "superAdmin") {
		return fail({ reason: "not_super_admin_user" });
	}
	return succeed({ id, userId: user.id, roleId: role.id });
};
