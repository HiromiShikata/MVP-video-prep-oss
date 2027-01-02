import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type {
	InvitationRecord,
	InvitationRepository,
} from "./adapter-interface/repository/InvitationRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type {
	PermissionActor,
	PermissionDenialReason,
} from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";
import { type EmailAddressError, normalizeEmailAddress } from "./emailAddress";
import { issueInvitation } from "./invitationIssue";
import { requirePermission } from "./permissionRequire";

export type InvitationCreateUseCaseDependencies = {
	invitationRepository: InvitationRepository;
	roleRepository: RoleRepository;
	organizationRepository: OrganizationRepository;
	idGenerator: IdGenerator;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	clock: Clock;
};

export type InvitationCreateInput = {
	actor: PermissionActor;
	email: string;
	roleId: string;
	organizationIds: readonly string[];
};

export type InvitationCreateOutput = {
	record: InvitationRecord;
	token: string;
};

export type InvitationCreateError =
	| { reason: PermissionDenialReason }
	| EmailAddressError
	| {
			reason:
				| "role_not_found"
				| "organization_not_found"
				| "organization_suspended";
	  };

export const InvitationCreateUseCase =
	(dependencies: InvitationCreateUseCaseDependencies) =>
	async (
		input: InvitationCreateInput,
	): Promise<DomainResult<InvitationCreateOutput, InvitationCreateError>> => {
		const permission = requirePermission(input.actor, {
			permissionCode: "user_invitation",
			operation: "invite",
			organizationIds: input.organizationIds,
		});
		if (!permission.ok) {
			return fail({ reason: permission.error });
		}
		const email = normalizeEmailAddress(input.email);
		if (!email.ok) {
			return fail(email.error);
		}
		const role = await dependencies.roleRepository.findById(input.roleId);
		if (role === null || role.tenantId !== input.actor.tenantId) {
			return fail({ reason: "role_not_found" });
		}
		if (role.kind === "superAdmin") {
			return fail({ reason: "role_not_found" });
		}
		const organizationIds = [...new Set(input.organizationIds)];
		for (const organizationId of organizationIds) {
			const organization = await dependencies.organizationRepository.findById(
				input.actor.tenantId,
				organizationId,
			);
			if (organization === null) {
				return fail({ reason: "organization_not_found" });
			}
			if (organization.status === "suspended") {
				return fail({ reason: "organization_suspended" });
			}
		}
		const issued = await issueInvitation(dependencies, {
			tenantId: input.actor.tenantId,
			email: email.value,
			assignment: { roleId: role.id, organizationIds },
		});
		return succeed(issued);
	};
