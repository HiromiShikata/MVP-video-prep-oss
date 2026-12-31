import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { Tenant } from "../entity/tenant";
import type { User } from "../entity/user";

export type TenantListUseCaseDependencies = {
	tenantRepository: TenantRepository;
	tenantUserRepository: TenantUserRepository;
};

export const TenantListUseCase =
	(dependencies: TenantListUseCaseDependencies) =>
	async (user: User): Promise<readonly Tenant[]> => {
		if (user.accountKind === "superAdmin") {
			return dependencies.tenantRepository.findAll();
		}
		const memberships = await dependencies.tenantUserRepository.findAllByUser(
			user.id,
		);
		const tenants = await Promise.all(
			memberships
				.filter((membership) => membership.status === "active")
				.map((membership) =>
					dependencies.tenantRepository.findById(membership.tenantId),
				),
		);
		return tenants.filter((tenant): tenant is Tenant => tenant !== null);
	};
