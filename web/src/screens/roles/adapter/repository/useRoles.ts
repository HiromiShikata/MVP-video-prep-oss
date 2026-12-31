import {
	defaultRecordClient,
	tenantPath,
	type RecordClient,
	type RoleRecord,
} from "../../../../api/tenantRecords";

/**
 * `POST /api/tenants/{tenantId}/roles`. The API takes the permissions and the
 * organizations, which the create form leaves empty; the role detail edits them.
 */
export const createRole = (
	tenantId: string,
	name: string,
	client: RecordClient = defaultRecordClient,
): Promise<{ role: RoleRecord }> =>
	client.request<{ role: RoleRecord }>({
		method: "POST",
		path: tenantPath(tenantId, "roles"),
		body: { name: name.trim(), permissions: [], organizationIds: [] },
	});
