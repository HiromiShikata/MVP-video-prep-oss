import type { Role } from "../../../domain/entity/role";
import type { RoleRepository } from "../../../domain/usecase/adapter-interface/repository/RoleRepository";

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

	async delete(roleId: string): Promise<void> {
		await this.db.prepare("DELETE FROM roles WHERE id = ?").bind(roleId).run();
	}
}
