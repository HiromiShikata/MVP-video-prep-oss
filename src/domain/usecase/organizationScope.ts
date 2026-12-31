export const resolveOrganizationIdsByTenantUser = async (
	deps: {
		tenantUserOrganizations: {
			findByTenantUserIds(
				tenantUserIds: readonly string[],
			): Promise<
				readonly import("../entity/tenantUserOrganization").TenantUserOrganization[]
			>;
		};
	},
	input: { tenantUserIds: readonly string[] },
): Promise<ReadonlyMap<string, readonly string[]>> => {
	const rows = await deps.tenantUserOrganizations.findByTenantUserIds(
		input.tenantUserIds,
	);
	const organizations = new Map<string, string[]>();
	for (const tenantUserId of input.tenantUserIds)
		organizations.set(tenantUserId, []);
	for (const row of rows) {
		const values = organizations.get(row.tenantUserId);
		if (values !== undefined && !values.includes(row.organizationId))
			values.push(row.organizationId);
	}
	return organizations;
};
