import {
	defaultRecordClient,
	tenantPath,
	type ApiMembershipStatus,
	type RecordClient,
	type TenantUserRecord,
} from "../../../../api/tenantRecords";

export type SaveTenantUserInput = {
	organizationIds?: ReadonlyArray<string>;
	roleIds?: ReadonlyArray<string>;
	status?: ApiMembershipStatus;
};

/** `PATCH /api/tenants/{tenantId}/users/{tenantUserId}` with `{organizationIds?, roleIds?, status?}`. */
export const saveTenantUser = (
	tenantId: string,
	tenantUserId: string,
	input: SaveTenantUserInput,
	client: RecordClient = defaultRecordClient,
): Promise<{ user: TenantUserRecord }> =>
	client.request<{ user: TenantUserRecord }>({
		method: "PATCH",
		path: tenantPath(tenantId, "users", tenantUserId),
		body: input,
	});

/** Stops a member: the only status change the users screen makes. */
export const suspendTenantUser = (
	tenantId: string,
	tenantUserId: string,
	client: RecordClient = defaultRecordClient,
) => saveTenantUser(tenantId, tenantUserId, { status: "suspended" }, client);
