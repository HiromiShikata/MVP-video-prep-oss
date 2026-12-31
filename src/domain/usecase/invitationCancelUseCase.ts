import type { Clock } from "./adapter-interface/external/Clock";
import type {
	InvitationRepository,
	InvitationRecord,
} from "./adapter-interface/repository/InvitationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";

export const InvitationCancelUseCase =
	(d: { invitationRepository: InvitationRepository; clock: Clock }) =>
	async (input: {
		actor: PermissionActor;
		invitationId: string;
	}): Promise<
		DomainResult<
			InvitationRecord,
			{
				reason:
					| "invitation_target_not_found"
					| "used"
					| "already_cancelled"
					| "not_granted";
			}
		>
	> => {
		const record =
			(await d.invitationRepository.findById?.(
				input.actor.tenantId,
				input.invitationId,
			)) ?? null;
		if (record === null) return fail({ reason: "invitation_target_not_found" });
		const permission = requirePermission(input.actor, {
			permissionCode: "user_invitation",
			operation: "invite",
			organizationIds: record.assignment.organizationIds,
		});
		if (!permission.ok) return fail({ reason: "not_granted" });
		if (record.invitation.usedAt !== null) return fail({ reason: "used" });
		if (record.invitation.cancelledAt !== null)
			return fail({ reason: "already_cancelled" });
		const cancelled = {
			...record,
			invitation: { ...record.invitation, cancelledAt: d.clock.now() },
		};
		await d.invitationRepository.save(cancelled);
		return succeed(cancelled);
	};
