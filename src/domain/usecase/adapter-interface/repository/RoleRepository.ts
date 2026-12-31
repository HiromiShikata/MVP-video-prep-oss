import type { Role } from "../../../entity/role";

export interface RoleRepository {
	findById(roleId: string): Promise<Role | null>;
	save(role: Role): Promise<void>;
	delete(roleId: string): Promise<void>;
}
