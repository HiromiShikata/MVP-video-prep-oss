import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type {
	PermissionActor,
	PermissionDenialReason,
} from "../entity/permissionDecision";
import { createTenant, type Tenant, type TenantError } from "../entity/tenant";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";

export type TenantUpdateUseCaseDependencies = {
	tenantRepository: TenantRepository;
};

export type TenantUpdateInput = {
	actor: PermissionActor;
	name?: string;
	sourceMediaRetentionDays?: number;
};

export type TenantUpdateError =
	{ reason: PermissionDenialReason | "tenant_not_found" } | TenantError;

export const TenantUpdateUseCase =
	(dependencies: TenantUpdateUseCaseDependencies) =>
	async (
		input: TenantUpdateInput,
	): Promise<DomainResult<Tenant, TenantUpdateError>> => {
		const permission = requirePermission(input.actor, {
			permissionCode: "tenant_setting",
			operation: "edit",
			organizationIds: [],
		});
		if (!permission.ok) {
			return fail({ reason: permission.error });
		}
		const current = await dependencies.tenantRepository.findById(
			input.actor.tenantId,
		);
		if (current === null) {
			return fail({ reason: "tenant_not_found" });
		}
		const validated = createTenant({
			id: current.id,
			name: input.name ?? current.name,
			sourceMediaRetentionDays:
				input.sourceMediaRetentionDays ?? current.sourceMediaRetentionDays,
			createdAt: current.createdAt,
		});
		if (!validated.ok) {
			return fail(validated.error);
		}
		const updated: Tenant = { ...validated.value, status: current.status };
		await dependencies.tenantRepository.save(updated);
		return succeed(updated);
	};
