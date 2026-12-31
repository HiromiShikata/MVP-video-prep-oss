import type { ApiListResponse } from "../../../../api/apiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { OrganizationListItem } from "../../domain/organizationListItem";

/** Loads `GET /api/tenants/{tenantId}/organizations`. */
export const useOrganizations = (tenantId: string) =>
	useApiResource<ApiListResponse<OrganizationListItem>>(
		`/api/tenants/${encodeURIComponent(tenantId)}/organizations`,
		"組織を読み込めませんでした。",
	);
