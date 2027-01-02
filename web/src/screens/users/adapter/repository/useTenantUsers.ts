import type { ApiListResponse } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { TenantUserChangeBody } from "../../domain/tenantUserChange";
import type { TenantUserApiItem } from "../../domain/tenantUserListItem";

const usersPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/users`;

export const useTenantUsers = (tenantId: string) =>
	useApiResource<ApiListResponse<TenantUserApiItem>>(
		usersPath(tenantId),
		"ユーザーを読み込めませんでした。",
	);

export const suspendTenantUser = (
	tenantId: string,
	tenantUserId: string,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: `${usersPath(tenantId)}/${encodeURIComponent(tenantUserId)}`,
		body: { status: "suspended" },
	});

export const changeTenantUser = (
	tenantId: string,
	tenantUserId: string,
	body: TenantUserChangeBody,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: `${usersPath(tenantId)}/${encodeURIComponent(tenantUserId)}`,
		body,
	});
