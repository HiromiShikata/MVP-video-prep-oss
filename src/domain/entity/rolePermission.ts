import { type DomainResult, fail, succeed } from "../result";
import {
	type PermissionCode,
	type PermissionOperation,
	permissionDefinitions,
	type VisibleScope,
} from "./permission";

export type RolePermission = {
	id: string;
	roleId: string;
	permissionCode: PermissionCode;
	operations: readonly PermissionOperation[];
	visibleScope: VisibleScope;
};

export type RolePermissionError =
	| { reason: "no_operation" }
	| { reason: "duplicate_operation"; operation: PermissionOperation }
	| { reason: "operation_not_in_permission"; operation: PermissionOperation }
	| { reason: "scope_not_in_permission"; visibleScope: VisibleScope };

export const createRolePermission = (
	input: RolePermission,
): DomainResult<RolePermission, RolePermissionError> => {
	if (input.operations.length === 0) {
		return fail({ reason: "no_operation" });
	}
	const definition = permissionDefinitions[input.permissionCode];
	const seen = new Set<PermissionOperation>();
	for (const operation of input.operations) {
		if (seen.has(operation)) {
			return fail({ reason: "duplicate_operation", operation });
		}
		seen.add(operation);
		if (!definition.operations.includes(operation)) {
			return fail({ reason: "operation_not_in_permission", operation });
		}
	}
	if (!definition.visibleScopes.includes(input.visibleScope)) {
		return fail({
			reason: "scope_not_in_permission",
			visibleScope: input.visibleScope,
		});
	}
	return succeed({ ...input, operations: [...input.operations] });
};
