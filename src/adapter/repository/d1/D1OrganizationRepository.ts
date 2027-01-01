import type { Organization } from "../../../domain/entity/organization";
import type { OrganizationRepository } from "../../../domain/usecase/adapter-interface/repository/OrganizationRepository";

type OrganizationRow = {
	id: string;
	tenant_id: string;
	name: string;
	status: Organization["status"];
};

const toOrganization = (row: OrganizationRow): Organization => ({
	id: row.id,
	tenantId: row.tenant_id,
	name: row.name,
	status: row.status,
});

type MemberCountQuery = {
	parentTable: "organizations" | "roles";
	assignmentTable: "tenant_user_organizations" | "tenant_user_roles";
	parentIdColumn: "organization_id" | "role_id";
};

export const findActiveMemberCountsByTenant = async (
	db: D1Database,
	tenantId: string,
	query: MemberCountQuery,
): Promise<ReadonlyMap<string, number>> => {
	const result = await db
		.prepare(
			`SELECT ${query.parentTable}.id, COUNT(DISTINCT tenant_users.id) AS member_count
			 FROM ${query.parentTable}
			 LEFT JOIN ${query.assignmentTable}
			   ON ${query.assignmentTable}.${query.parentIdColumn} = ${query.parentTable}.id
			 LEFT JOIN tenant_users
			   ON tenant_users.id = ${query.assignmentTable}.tenant_user_id
			  AND tenant_users.tenant_id = ${query.parentTable}.tenant_id
			  AND tenant_users.status = 'active'
			 WHERE ${query.parentTable}.tenant_id = ?
			 GROUP BY ${query.parentTable}.id`,
		)
		.bind(tenantId)
		.all<{ id: string; member_count: number }>();
	return new Map(result.results.map((row) => [row.id, row.member_count]));
};

export class D1OrganizationRepository implements OrganizationRepository {
	constructor(private readonly db: D1Database) {}

	async findById(
		tenantId: string,
		organizationId: string,
	): Promise<Organization | null> {
		const row = await this.db
			.prepare("SELECT * FROM organizations WHERE tenant_id = ? AND id = ?")
			.bind(tenantId, organizationId)
			.first<OrganizationRow>();
		return row === null ? null : toOrganization(row);
	}

	async findByTenant(tenantId: string): Promise<readonly Organization[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM organizations WHERE tenant_id = ? ORDER BY name, id",
			)
			.bind(tenantId)
			.all<OrganizationRow>();
		return result.results.map(toOrganization);
	}

	async findActiveMemberCountsByTenant(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		const result = await this.db
			.prepare(
				`SELECT organizations.id, COUNT(DISTINCT tenant_users.id) AS member_count
				 FROM organizations
				 LEFT JOIN tenant_user_organizations
				   ON tenant_user_organizations.organization_id = organizations.id
				 LEFT JOIN tenant_users
				   ON tenant_users.id = tenant_user_organizations.tenant_user_id
				  AND tenant_users.tenant_id = organizations.tenant_id
				  AND tenant_users.status = 'active'
				 WHERE organizations.tenant_id = ?
				 GROUP BY organizations.id`,
			)
			.bind(tenantId)
			.all<{ id: string; member_count: number }>();
		return new Map(result.results.map((row) => [row.id, row.member_count]));
	}

	async save(organization: Organization): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO organizations (id, tenant_id, name, status)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET name = excluded.name, status = excluded.status`,
			)
			.bind(
				organization.id,
				organization.tenantId,
				organization.name,
				organization.status,
			)
			.run();
	}
}
