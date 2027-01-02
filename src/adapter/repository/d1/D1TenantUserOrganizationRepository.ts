import type { TenantUserOrganization } from "../../../domain/entity/tenantUserOrganization";
import type { TenantUserOrganizationRepository } from "../../../domain/usecase/adapter-interface/repository/TenantUserOrganizationRepository";

export class D1TenantUserOrganizationRepository
	implements TenantUserOrganizationRepository
{
	constructor(private readonly db: D1Database) {}

	async save(tenantUserOrganization: TenantUserOrganization): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO NOTHING`,
			)
			.bind(
				tenantUserOrganization.id,
				tenantUserOrganization.tenantId,
				tenantUserOrganization.tenantUserId,
				tenantUserOrganization.organizationId,
			)
			.run();
	}
	async findByTenant(
		tenantId: string,
	): Promise<readonly TenantUserOrganization[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM tenant_user_organizations WHERE tenant_id = ? ORDER BY id",
			)
			.bind(tenantId)
			.all<{
				id: string;
				tenant_id: string;
				tenant_user_id: string;
				organization_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			tenantUserId: row.tenant_user_id,
			organizationId: row.organization_id,
		}));
	}
	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserOrganization[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM tenant_user_organizations WHERE tenant_id = ? AND tenant_user_id = ? ORDER BY id",
			)
			.bind(tenantId, tenantUserId)
			.all<{
				id: string;
				tenant_id: string;
				tenant_user_id: string;
				organization_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			tenantUserId: row.tenant_user_id,
			organizationId: row.organization_id,
		}));
	}
	async findByTenantUserIds(
		tenantUserIds: readonly string[],
	): Promise<readonly TenantUserOrganization[]> {
		if (tenantUserIds.length === 0) return [];
		const placeholders = tenantUserIds.map(() => "?").join(", ");
		const result = await this.db
			.prepare(
				`SELECT * FROM tenant_user_organizations WHERE tenant_user_id IN (${placeholders}) ORDER BY id`,
			)
			.bind(...tenantUserIds)
			.all<{
				id: string;
				tenant_id: string;
				tenant_user_id: string;
				organization_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			tenantUserId: row.tenant_user_id,
			organizationId: row.organization_id,
		}));
	}
	async replaceForTenantUser(
		tenantId: string,
		tenantUserId: string,
		rows: readonly TenantUserOrganization[],
	): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					"DELETE FROM tenant_user_organizations WHERE tenant_id = ? AND tenant_user_id = ?",
				)
				.bind(tenantId, tenantUserId),
			...rows.map((row) =>
				this.db
					.prepare(
						"INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id) VALUES (?, ?, ?, ?)",
					)
					.bind(row.id, row.tenantId, row.tenantUserId, row.organizationId),
			),
		]);
	}
}
