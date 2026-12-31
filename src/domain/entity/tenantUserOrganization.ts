import { type DomainResult, fail, succeed } from "../result";
import type { Organization } from "./organization";
import type { TenantUser } from "./tenantUser";

export type TenantUserOrganization = {
	id: string;
	tenantId: string;
	tenantUserId: string;
	organizationId: string;
};

export type TenantUserOrganizationError = { reason: "tenant_mismatch" };

export const assignTenantUserOrganization = (
	id: string,
	tenantUser: TenantUser,
	organization: Organization,
): DomainResult<TenantUserOrganization, TenantUserOrganizationError> =>
	tenantUser.tenantId !== organization.tenantId
		? fail({ reason: "tenant_mismatch" })
		: succeed({
				id,
				tenantId: tenantUser.tenantId,
				tenantUserId: tenantUser.id,
				organizationId: organization.id,
			});
