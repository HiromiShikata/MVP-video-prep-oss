import {
	defaultRecordClient,
	tenantPath,
	type RecordClient,
	type RoleRecord,
} from "../../../../api/tenantRecords";
import type { GrantedRolePermission } from "../../domain/roleDraft";

export type SaveRoleInput = {
	name: string;
	permissions: ReadonlyArray<GrantedRolePermission>;
	organizationIds: ReadonlyArray<string>;
};

/** `PATCH /api/tenants/{tenantId}/roles/{roleId}` with the name, the permissions and the organizations. */
export const saveRole = (
	tenantId: string,
	roleId: string,
	input: SaveRoleInput,
	client: RecordClient = defaultRecordClient,
): Promise<{ role: RoleRecord }> =>
	client.request<{ role: RoleRecord }>({
		method: "PATCH",
		path: tenantPath(tenantId, "roles", roleId),
		body: {
			name: input.name.trim(),
			permissions: input.permissions,
			organizationIds: [...input.organizationIds],
		},
	});

/** `DELETE /api/tenants/{tenantId}/roles/{roleId}` answers 204 when the custom role is removed. */
export const deleteRole = (
	tenantId: string,
	roleId: string,
	client: RecordClient = defaultRecordClient,
): Promise<unknown> =>
	client.request({
		method: "DELETE",
		path: tenantPath(tenantId, "roles", roleId),
	});
