import { browserApiClient } from "../../../../api/browserApiClient";
import type { Timestamp } from "../../../../../../src/domain/entity/timestamp";
import type { TenantCreateInput } from "../../domain/tenantCreateInput";

export type CreatedTenant = {
	tenant: { id: string; name: string };
	/** The invitation link is returned once here and never again. */
	ownerInvitation: { acceptUrl: string; expiresAt: Timestamp; email: string };
};

/** `POST /api/tenants` creates the tenant and its Owner invitation. */
export const useTenantCreate = () => ({
	createTenant: (input: TenantCreateInput): Promise<CreatedTenant> =>
		browserApiClient.request<CreatedTenant>({
			method: "POST",
			path: "/api/tenants",
			body: {
				name: input.name,
				ownerEmail: input.ownerEmail,
				sourceMediaRetentionDays: Number(input.sourceMediaRetentionDays),
			},
		}),
});
