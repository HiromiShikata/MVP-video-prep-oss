import type { ApiListResponse } from "../../../../api/apiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { TenantListItem } from "../../domain/tenantListItem";

/** Loads `GET /api/tenants`, the tenants a SuperAdmin may open. */
export const useTenantList = () =>
	useApiResource<ApiListResponse<TenantListItem>>(
		"/api/tenants",
		"テナントを読み込めませんでした。",
	);
