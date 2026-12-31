import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type {
	InvitationRepository,
	InvitationRecord,
} from "./adapter-interface/repository/InvitationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import { createTenant, type Tenant, type TenantError } from "../entity/tenant";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";
import { normalizeEmailAddress, type EmailAddressError } from "./emailAddress";
import { issueInvitation } from "./invitationIssue";

export type TenantCreateUseCaseDependencies = {
	tenantRepository: TenantRepository;
	roleRepository: RoleRepository;
	invitationRepository: InvitationRepository;
	idGenerator: IdGenerator;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	clock: Clock;
};

export type TenantCreateInput = {
	requester: User;
	name: string;
	sourceMediaRetentionDays: number;
	ownerEmail: string;
};

export type TenantCreateOutput = {
	tenant: Tenant;
	ownerInvitation: InvitationRecord;
	token: string;
};

export type TenantCreateError =
	{ reason: "not_super_admin" } | TenantError | EmailAddressError;

export const TenantCreateUseCase =
	(dependencies: TenantCreateUseCaseDependencies) =>
	async (
		input: TenantCreateInput,
	): Promise<DomainResult<TenantCreateOutput, TenantCreateError>> => {
		if (input.requester.accountKind !== "superAdmin") {
			return fail({ reason: "not_super_admin" });
		}
		const email = normalizeEmailAddress(input.ownerEmail);
		if (!email.ok) {
			return fail(email.error);
		}
		const tenantResult = createTenant({
			id: dependencies.idGenerator.generate(),
			name: input.name,
			sourceMediaRetentionDays: input.sourceMediaRetentionDays,
			createdAt: dependencies.clock.now(),
		});
		if (!tenantResult.ok) {
			return fail(tenantResult.error);
		}
		const tenant = tenantResult.value;
		await dependencies.tenantRepository.save(tenant);
		const ownerRole = {
			id: dependencies.idGenerator.generate(),
			tenantId: tenant.id,
			name: "Owner",
			kind: "owner" as const,
		};
		await dependencies.roleRepository.save(ownerRole);
		const issued = await issueInvitation(dependencies, {
			tenantId: tenant.id,
			email: email.value,
			assignment: { roleId: ownerRole.id, organizationIds: [] },
		});
		return succeed({
			tenant,
			ownerInvitation: issued.record,
			token: issued.token,
		});
	};
