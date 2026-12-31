import type { Clock } from "./adapter-interface/external/Clock";
import type {
	InvitationRecord,
	InvitationRepository,
} from "./adapter-interface/repository/InvitationRepository";
import type {
	PermissionActor,
	PermissionDenialReason,
} from "../entity/permissionDecision";
import {
	type InvitationState,
	resolveInvitationState,
} from "../entity/invitation";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";

export type InvitationListUseCaseDependencies = {
	invitationRepository: InvitationRepository;
	clock: Clock;
};

export type InvitationListItem = {
	record: InvitationRecord;
	state: InvitationState;
};

export const InvitationListUseCase =
	(dependencies: InvitationListUseCaseDependencies) =>
	async (
		actor: PermissionActor,
	): Promise<
		DomainResult<
			readonly InvitationListItem[],
			{ reason: PermissionDenialReason }
		>
	> => {
		const permission = requirePermission(actor, {
			permissionCode: "user_invitation",
			operation: "view",
			organizationIds: [],
		});
		if (!permission.ok) {
			return fail({ reason: permission.error });
		}
		const now = dependencies.clock.now();
		const records = await dependencies.invitationRepository.findByTenant(
			actor.tenantId,
		);
		return succeed(
			records.map((record) => ({
				record,
				state: resolveInvitationState(record.invitation, now),
			})),
		);
	};
