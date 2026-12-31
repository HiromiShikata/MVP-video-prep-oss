import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";
import { decision } from "./managementHelpers";
export const OrganizationListUseCase =
	(d: { organizationRepository: OrganizationRepository }) =>
	async (input: {
		actor: PermissionActor;
	}): Promise<
		DomainResult<
			readonly import("../entity/organization").Organization[],
			{ reason: string }
		>
	> => {
		const rows = await d.organizationRepository.findByTenant(
			input.actor.tenantId,
		);
		const memberCounts =
			(await d.organizationRepository.findActiveMemberCountsByTenant?.(
				input.actor.tenantId,
			)) ?? new Map<string, number>();
		const visible = rows
			.filter((row) => decision(input.actor, [row.id]).allowed)
			.map((row) => ({
				...row,
				memberCount: memberCounts.get(row.id) ?? 0,
			}));
		// An empty list is the answer for a tenant with no organizations yet, so the
		// refusal is only for an actor with no view grant at all.
		const access = decision(input.actor, []);
		if (
			visible.length === 0 &&
			!access.allowed &&
			access.reason === "not_granted"
		)
			return fail({ reason: "not_granted" });
		return succeed(visible);
	};
