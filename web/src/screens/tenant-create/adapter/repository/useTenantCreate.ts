import { browserApiClient } from "../../../../api/browserApiClient";
import type { Timestamp } from "../../../../../../src/domain/entity/timestamp";
import type { TenantCreateInput } from "../../domain/tenantCreateInput";

export type CreatedTenant = {
	tenant: { id: string; name: string };
	ownerInvitation: { acceptUrl: string; expiresAt: Timestamp; email: string };
};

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
