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
import type { TimestampError } from "../entity/timestamp";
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
			{ reason: PermissionDenialReason } | TimestampError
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
		const items: InvitationListItem[] = [];
		for (const record of records) {
			const state = resolveInvitationState(record.invitation, now);
			if (!state.ok) {
				return fail(state.error);
			}
			items.push({ record, state: state.value });
		}
		return succeed(items);
	};
