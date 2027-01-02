import {
	type PermissionCode,
	type PermissionOperation,
	permissionCodes,
	permissionDefinitions,
	type VisibleScope,
} from "../../../domain/entity/permission";
import type { PermissionGrant } from "../../../domain/entity/permissionDecision";
import type { PermissionGrantRepository } from "../../../domain/usecase/adapter-interface/repository/PermissionGrantRepository";

type TenantUserRoleGrantRow = {
	role_id: string;
	role_kind: PermissionGrant["roleKind"];
	permission_code: PermissionCode | null;
	operations: string | null;
	visible_scope: VisibleScope | null;
};

type RoleOrganizationRow = {
	role_id: string;
	organization_id: string;
};

const ownerGrants = (): readonly PermissionGrant[] =>
	permissionCodes.map((permissionCode) => ({
		roleKind: "owner",
		permissionCode,
		operations: permissionDefinitions[permissionCode].operations,
		visibleScope: "tenant",
		roleOrganizationIds: [],
	}));

export class D1PermissionGrantRepository implements PermissionGrantRepository {
	constructor(private readonly db: D1Database) {}

	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly PermissionGrant[]> {
		const roleRows = await this.db
			.prepare(
				`SELECT tur.role_id AS role_id, r.kind AS role_kind,
				        rp.permission_code AS permission_code, rp.operations AS operations,
				        rp.visible_scope AS visible_scope
				 FROM tenant_user_roles tur
				 JOIN roles r ON r.id = tur.role_id
				 LEFT JOIN role_permissions rp ON rp.role_id = r.id
				 WHERE tur.tenant_id = ? AND tur.tenant_user_id = ?`,
			)
			.bind(tenantId, tenantUserId)
			.all<TenantUserRoleGrantRow>();
		const organizationRows = await this.db
			.prepare(
				`SELECT role_id, organization_id FROM role_organizations WHERE tenant_id = ?`,
			)
			.bind(tenantId)
			.all<RoleOrganizationRow>();
		const organizationIdsByRole = new Map<string, string[]>();
		for (const row of organizationRows.results) {
			const ids = organizationIdsByRole.get(row.role_id) ?? [];
			ids.push(row.organization_id);
			organizationIdsByRole.set(row.role_id, ids);
		}
		const grants: PermissionGrant[] = [];
		for (const row of roleRows.results) {
			if (row.role_kind === "owner") {
				grants.push(...ownerGrants());
				continue;
			}
			if (
				row.permission_code === null ||
				row.operations === null ||
				row.visible_scope === null
			) {
				continue;
			}
			grants.push({
				roleKind: row.role_kind,
				permissionCode: row.permission_code,
				operations: JSON.parse(row.operations) as PermissionOperation[],
				visibleScope: row.visible_scope,
				roleOrganizationIds: organizationIdsByRole.get(row.role_id) ?? [],
			});
		}
		return grants;
	}
}
