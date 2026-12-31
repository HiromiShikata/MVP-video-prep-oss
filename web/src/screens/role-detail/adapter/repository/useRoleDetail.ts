import type { RoleKind } from "../../../../../../src/domain/entity/role";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { GrantedRolePermission } from "../../domain/roleDraft";
import type { RoleUpdateBody } from "../../domain/roleOrganizationScope";

/** `GET /api/tenants/{tenantId}/roles/{roleId}` answers the role, what it holds and the organizations it sees. */
export type RoleDetailResponse = {
	role: {
		id: string;
		name: string;
		kind: RoleKind;
		memberCount: number;
	};
	permissions: ReadonlyArray<GrantedRolePermission>;
	organizationIds: ReadonlyArray<string>;
};

const rolePath = (tenantId: string, roleId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`;

export const useRoleDetail = (tenantId: string, roleId: string) =>
	useApiResource<RoleDetailResponse>(
		rolePath(tenantId, roleId),
		"ロールを読み込めませんでした。",
	);

/** `PATCH` replaces the name, the permissions and the organizations of a custom role. */
export const saveRole = (
	tenantId: string,
	roleId: string,
	body: RoleUpdateBody,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: rolePath(tenantId, roleId),
		body,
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
