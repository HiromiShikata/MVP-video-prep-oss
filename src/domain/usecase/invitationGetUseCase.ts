import type { Clock } from "./adapter-interface/external/Clock";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { InvitationRepository } from "./adapter-interface/repository/InvitationRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import {
	type InvitationState,
	resolveInvitationState,
} from "../entity/invitation";
import type { TimestampError } from "../entity/timestamp";
import { type DomainResult, fail, succeed } from "../result";

export type InvitationGetUseCaseDependencies = {
	invitationRepository: InvitationRepository;
	tenantRepository: TenantRepository;
	userRepository: UserRepository;
	tokenHasher: TokenHasher;
	clock: Clock;
};

export type InvitationGetOutput = {
	tenantName: string;
	email: string;
	expiresAt: string;
	accountExists: boolean;
};

export type InvitationGetError =
	| { reason: "invitation_not_found" | "tenant_not_found" | "tenant_suspended" }
	| { reason: Exclude<InvitationState, "valid"> }
	| TimestampError;

export const InvitationGetUseCase =
	(dependencies: InvitationGetUseCaseDependencies) =>
	async (
		token: string,
	): Promise<DomainResult<InvitationGetOutput, InvitationGetError>> => {
		const record = await dependencies.invitationRepository.findByTokenHash(
			await dependencies.tokenHasher.hash(token),
		);
		if (record === null) {
			return fail({ reason: "invitation_not_found" });
		}
		const state = resolveInvitationState(
			record.invitation,
			dependencies.clock.now(),
		);
		if (!state.ok) {
			return fail(state.error);
		}
		if (state.value !== "valid") {
			return fail({ reason: state.value });
		}
		const tenant = await dependencies.tenantRepository.findById(
			record.invitation.tenantId,
		);
		if (tenant === null) {
			return fail({ reason: "tenant_not_found" });
		}
		if (tenant.status === "suspended") {
			return fail({ reason: "tenant_suspended" });
		}
		const existing = await dependencies.userRepository.findByEmail(
			record.invitation.email,
		);
		return succeed({
			tenantName: tenant.name,
			email: record.invitation.email,
			expiresAt: record.invitation.expiresAt,
			accountExists: existing !== null,
		});
	};
