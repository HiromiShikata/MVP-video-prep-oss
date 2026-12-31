import type { ApiListResponse } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { RoleListItem } from "../../domain/roleListItem";

const rolesPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/roles`;

/** Loads `GET /api/tenants/{tenantId}/roles`. */
export const useRoles = (tenantId: string) =>
	useApiResource<ApiListResponse<RoleListItem>>(
		rolesPath(tenantId),
		"ロールを読み込めませんでした。",
	);

/** `POST /api/tenants/{tenantId}/roles` creates a custom role and answers its id. */
export const createRole = (
	tenantId: string,
	name: string,
): Promise<{ role: { id: string } }> =>
	browserApiClient.request<{ role: { id: string } }>({
		method: "POST",
		path: rolesPath(tenantId),
		body: { name: name.trim() },
	});
