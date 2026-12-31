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
