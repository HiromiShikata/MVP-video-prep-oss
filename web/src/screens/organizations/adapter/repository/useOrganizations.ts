import {
	defaultRecordClient,
	tenantPath,
	type ApiMembershipStatus,
	type OrganizationRecord,
	type RecordClient,
} from "../../../../api/tenantRecords";

/** `POST /api/tenants/{tenantId}/organizations` with `{name}`. */
export const createOrganization = (
	tenantId: string,
	name: string,
	client: RecordClient = defaultRecordClient,
): Promise<{ organization: OrganizationRecord }> =>
	client.request<{ organization: OrganizationRecord }>({
		method: "POST",
		path: tenantPath(tenantId, "organizations"),
		body: { name },
	});

export type UpdateOrganizationInput = {
	name?: string;
	status?: ApiMembershipStatus;
};

/** `PATCH /api/tenants/{tenantId}/organizations/{organizationId}` renames or changes the status. */
export const updateOrganization = (
	tenantId: string,
	organizationId: string,
	input: UpdateOrganizationInput,
	client: RecordClient = defaultRecordClient,
): Promise<{ organization: OrganizationRecord }> =>
	client.request<{ organization: OrganizationRecord }>({
		method: "PATCH",
		path: tenantPath(tenantId, "organizations", organizationId),
		body: input,
	});
