import type { ApiListResponse } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";

const usersPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/users`;

/** Loads `GET /api/tenants/{tenantId}/users`. */
export const useTenantUsers = (tenantId: string) =>
	useApiResource<ApiListResponse<TenantUserListItem>>(
		usersPath(tenantId),
		"ユーザーを読み込めませんでした。",
	);

/** `PATCH /api/tenants/{tenantId}/users/{id}` stops a member. */
export const suspendTenantUser = (
	tenantId: string,
	tenantUserId: string,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: `${usersPath(tenantId)}/${encodeURIComponent(tenantUserId)}`,
		body: { status: "suspended" },
	});
