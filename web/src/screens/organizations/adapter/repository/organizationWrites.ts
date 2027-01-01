import { browserApiClient } from "../../../../api/browserApiClient";
import type { OrganizationNameBody } from "../../domain/organizationForm";

const organizationsPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/organizations`;

/** `POST /api/tenants/{tenantId}/organizations` creates an organization. */
export const createOrganization = (
	tenantId: string,
	body: OrganizationNameBody,
): Promise<unknown> =>
	browserApiClient.request({
		method: "POST",
		path: organizationsPath(tenantId),
		body,
	});

/** `PATCH /api/tenants/{tenantId}/organizations/{id}` renames an organization. */
export const renameOrganization = (
	tenantId: string,
	organizationId: string,
	body: OrganizationNameBody,
): Promise<unknown> =>
	browserApiClient.request({
		method: "PATCH",
		path: `${organizationsPath(tenantId)}/${encodeURIComponent(organizationId)}`,
		body,
	});
