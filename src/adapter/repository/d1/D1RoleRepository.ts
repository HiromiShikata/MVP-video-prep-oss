import type { Role } from "../../../domain/entity/role";
import type { RoleRepository } from "../../../domain/usecase/adapter-interface/repository/RoleRepository";
import type { RolePermission } from "../../../domain/entity/rolePermission";
import type { RoleOrganization } from "../../../domain/entity/roleOrganization";
import { findActiveMemberCountsByTenant } from "./D1OrganizationRepository";

type RoleRow = {
	id: string;
	tenant_id: string | null;
	name: string;
	kind: Role["kind"];
};

const toRole = (row: RoleRow): Role => ({
	id: row.id,
	tenantId: row.tenant_id,
	name: row.name,
	kind: row.kind,
});

export class D1RoleRepository implements RoleRepository {
	constructor(private readonly db: D1Database) {}

	async findById(roleId: string): Promise<Role | null> {
		const row = await this.db
			.prepare("SELECT * FROM roles WHERE id = ?")
			.bind(roleId)
			.first<RoleRow>();
		return row === null ? null : toRole(row);
	}

	async save(role: Role): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO roles (id, tenant_id, name, kind)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
			)
			.bind(role.id, role.tenantId, role.name, role.kind)
			.run();
	}

	async findByTenant(tenantId: string): Promise<readonly Role[]> {
		const result = await this.db
			.prepare("SELECT * FROM roles WHERE tenant_id = ? ORDER BY name, id")
			.bind(tenantId)
			.all<RoleRow>();
		return result.results.map(toRole);
	}

	async findActiveMemberCountsByTenant(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		const result = await this.db
			.prepare(
				`SELECT roles.id, COUNT(DISTINCT tenant_users.id) AS member_count
				 FROM roles
				 LEFT JOIN tenant_user_roles
				   ON tenant_user_roles.role_id = roles.id
				 LEFT JOIN tenant_users
				   ON tenant_users.id = tenant_user_roles.tenant_user_id
				  AND tenant_users.tenant_id = roles.tenant_id
				  AND tenant_users.status = 'active'
				 WHERE roles.tenant_id = ?
				 GROUP BY roles.id`,
			)
			.bind(tenantId)
			.all<{ id: string; member_count: number }>();
		return new Map(result.results.map((row) => [row.id, row.member_count]));
	}

	async findPermissions(roleId: string): Promise<readonly RolePermission[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM role_permissions WHERE role_id = ? ORDER BY permission_code",
			)
			.bind(roleId)
			.all<{
				id: string;
				role_id: string;
				permission_code: RolePermission["permissionCode"];
				operations: string;
				visible_scope: RolePermission["visibleScope"];
			}>();
		return result.results.map((row) => ({
			id: row.id,
			roleId: row.role_id,
			permissionCode: row.permission_code,
			operations: JSON.parse(row.operations) as RolePermission["operations"],
			visibleScope: row.visible_scope,
		}));
	}

	async findRoleOrganizations(
		roleId: string,
	): Promise<readonly RoleOrganization[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM role_organizations WHERE role_id = ? ORDER BY organization_id",
			)
			.bind(roleId)
			.all<{
				id: string;
				tenant_id: string;
				role_id: string;
				organization_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			roleId: row.role_id,
			organizationId: row.organization_id,
		}));
	}

	async countAssignments(roleId: string): Promise<number> {
		const row = await this.db
			.prepare(
				`SELECT COUNT(*) AS count FROM tenant_user_roles
				 JOIN tenant_users
				   ON tenant_users.id = tenant_user_roles.tenant_user_id
				  AND tenant_users.tenant_id = tenant_user_roles.tenant_id
				 WHERE tenant_user_roles.role_id = ?
				   AND tenant_users.status = 'active'`,
			)
			.bind(roleId)
			.first<{ count: number }>();
		return row?.count ?? 0;
	}

	async saveDefinition(
		role: Role,
		permissions: readonly RolePermission[],
		roleOrganizations: readonly RoleOrganization[],
	): Promise<void> {
		const statements = [
			this.db
				.prepare(
					`INSERT INTO roles (id, tenant_id, name, kind) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
				)
				.bind(role.id, role.tenantId, role.name, role.kind),
			this.db
				.prepare("DELETE FROM role_permissions WHERE role_id = ?")
				.bind(role.id),
			...permissions.map((permission) =>
				this.db
					.prepare(
						"INSERT INTO role_permissions (id, role_id, permission_code, operations, visible_scope) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(
						permission.id,
						permission.roleId,
						permission.permissionCode,
						JSON.stringify(permission.operations),
						permission.visibleScope,
					),
			),
			this.db
				.prepare("DELETE FROM role_organizations WHERE role_id = ?")
				.bind(role.id),
			...roleOrganizations.map((organization) =>
				this.db
					.prepare(
						"INSERT INTO role_organizations (id, tenant_id, role_id, organization_id) VALUES (?, ?, ?, ?)",
					)
					.bind(
						organization.id,
						organization.tenantId,
						organization.roleId,
						organization.organizationId,
					),
			),
		];
		await this.db.batch(statements);
	}

	async delete(roleId: string): Promise<void> {
		await this.db.batch([
			this.db
				.prepare("DELETE FROM role_permissions WHERE role_id = ?")
				.bind(roleId),
			this.db
				.prepare("DELETE FROM role_organizations WHERE role_id = ?")
				.bind(roleId),
			this.db.prepare("DELETE FROM roles WHERE id = ?").bind(roleId),
		]);
	}
}
