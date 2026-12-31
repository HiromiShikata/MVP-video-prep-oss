import type { TenantRepository } from "../../../domain/usecase/adapter-interface/repository/TenantRepository";
import type { Tenant } from "../../../domain/entity/tenant";
export class D1TenantRepository implements TenantRepository {
	constructor(private readonly db: D1Database) {}
	async findById(id: string) {
		const r = await this.db
			.prepare("SELECT * FROM tenants WHERE id=?")
			.bind(id)
			.first<Record<string, unknown>>();
		return r ? this.map(r) : null;
	}
	async save(t: Tenant) {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO tenants (id,name,status,source_media_retention_days,created_at) VALUES (?,?,?,?,?)",
			)
			.bind(t.id, t.name, t.status, t.sourceMediaRetentionDays, t.createdAt)
			.run();
	}
	private map(r: Record<string, unknown>): Tenant {
		return {
			id: String(r.id),
			name: String(r.name),
			status: r.status as Tenant["status"],
			sourceMediaRetentionDays: Number(r.source_media_retention_days),
			createdAt: String(r.created_at),
		};
	}
}
