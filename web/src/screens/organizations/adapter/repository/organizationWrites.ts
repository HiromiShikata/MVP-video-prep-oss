import { browserApiClient } from "../../../../api/browserApiClient";
import type { OrganizationNameBody } from "../../domain/organizationForm";

const organizationsPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/organizations`;

export const createOrganization = (
	tenantId: string,
	body: OrganizationNameBody,
): Promise<unknown> =>
	browserApiClient.request({
		method: "POST",
		path: organizationsPath(tenantId),
		body,
	});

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
