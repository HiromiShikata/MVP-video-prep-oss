import type { Tenant } from "../../../domain/entity/tenant";
import type { TenantRepository } from "../../../domain/usecase/adapter-interface/repository/TenantRepository";

type TenantRow = {
	id: string;
	name: string;
	status: Tenant["status"];
	source_media_retention_days: number;
	created_at: string;
};

const toTenant = (row: TenantRow): Tenant => ({
	id: row.id,
	name: row.name,
	status: row.status,
	sourceMediaRetentionDays: row.source_media_retention_days,
	createdAt: row.created_at,
});

export class D1TenantRepository implements TenantRepository {
	constructor(private readonly db: D1Database) {}

	async findById(tenantId: string): Promise<Tenant | null> {
		const row = await this.db
			.prepare("SELECT * FROM tenants WHERE id = ?")
			.bind(tenantId)
			.first<TenantRow>();
		return row === null ? null : toTenant(row);
	}

	async findAll(): Promise<readonly Tenant[]> {
		const result = await this.db
			.prepare("SELECT * FROM tenants ORDER BY created_at, id")
			.all<TenantRow>();
		return result.results.map(toTenant);
	}

	async save(tenant: Tenant): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO tenants (id, name, status, source_media_retention_days, created_at)
				 VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET
				   name = excluded.name,
				   status = excluded.status,
				   source_media_retention_days = excluded.source_media_retention_days`,
			)
			.bind(
				tenant.id,
				tenant.name,
				tenant.status,
				tenant.sourceMediaRetentionDays,
				tenant.createdAt,
			)
			.run();
	}
}
