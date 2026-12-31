import type { RoleKind } from "../../../../../../src/domain/entity/role";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { GrantedRolePermission } from "../../domain/roleDraft";

/** `GET /api/tenants/{tenantId}/roles/{roleId}` answers the role and what it holds. */
export type RoleDetailResponse = {
	role: {
		id: string;
		name: string;
		kind: RoleKind;
		memberCount: number;
	};
	permissions: ReadonlyArray<GrantedRolePermission>;
};

const rolePath = (tenantId: string, roleId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`;

export const useRoleDetail = (tenantId: string, roleId: string) =>
	useApiResource<RoleDetailResponse>(
		rolePath(tenantId, roleId),
		"ロールを読み込めませんでした。",
	);

/** `PATCH` replaces the name and the permissions of a custom role. */
export const saveRole = (
	tenantId: string,
	roleId: string,
	name: string,
	permissions: ReadonlyArray<GrantedRolePermission>,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: rolePath(tenantId, roleId),
		body: { name: name.trim(), permissions },
	});

/** `DELETE` removes a custom role. */
export const deleteRole = (
	tenantId: string,
	roleId: string,
): Promise<unknown> =>
	browserApiClient.request({
		method: "DELETE",
		path: rolePath(tenantId, roleId),
	});
