import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { InvitationRecord } from "./adapter-interface/repository/InvitationRepository";
import type { InvitationRepository } from "./adapter-interface/repository/InvitationRepository";
import type { Clock } from "./adapter-interface/external/Clock";
import { InvitationCancelUseCase } from "./invitationCancelUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "tenant-user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["invite"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};

const record: InvitationRecord = {
	invitation: {
		id: "invitation-a",
		tenantId: "tenant-a",
		email: "invitee@example.com",
		tokenHash: "hash(token)",
		expiresAt: "2027-01-08T00:00:00.000Z",
		cancelledAt: null,
		usedAt: null,
	},
	assignment: { roleId: "role-a", organizationIds: ["organization-a"] },
};

class Invitations implements InvitationRepository {
	current: InvitationRecord | null = record;
	saved: InvitationRecord[] = [];
	async findById(tenantId: string, invitationId: string) {
		return this.current?.invitation.tenantId === tenantId &&
			this.current.invitation.id === invitationId
			? this.current
			: null;
	}
	async findByTokenHash() {
		return null;
	}
	async findByTenant() {
		return [];
	}
	async save(value: InvitationRecord) {
		this.saved.push(value);
	}
}

class FixedClock implements Clock {
	now() {
		return "2027-01-01T00:00:00.000Z" as const;
	}
}

const setup = (current: InvitationRecord | null = record) => {
	const invitationRepository = new Invitations();
	invitationRepository.current = current;
	const cancel = InvitationCancelUseCase({
		invitationRepository,
		clock: new FixedClock(),
	});
	return { cancel, invitationRepository };
};

describe("InvitationCancelUseCase", () => {
	it("cancels a valid invitation and saves the cancelled record", async () => {
		const { cancel, invitationRepository } = setup();
		const result = await cancel({ actor, invitationId: "invitation-a" });
		expect(result).toEqual({
			ok: true,
			value: {
				...record,
				invitation: {
					...record.invitation,
					cancelledAt: "2027-01-01T00:00:00.000Z",
				},
			},
		});
		expect(invitationRepository.saved).toHaveLength(1);
	});

	it.each([
		{
			name: "a missing invitation",
			current: null,
			reason: "invitation_target_not_found",
		},
		{
			name: "a used invitation",
			current: {
				...record,
				invitation: {
					...record.invitation,
					usedAt: "2027-01-01T00:00:00.000Z",
				},
			},
			reason: "used",
		},
		{
			name: "an already cancelled invitation",
			current: {
				...record,
				invitation: {
					...record.invitation,
					cancelledAt: "2027-01-01T00:00:00.000Z",
				},
			},
			reason: "already_cancelled",
		},
	])("refuses $name", async ({ current, reason }) => {
		const { cancel, invitationRepository } = setup(current);
		const result = await cancel({ actor, invitationId: "invitation-a" });
		expect(result).toEqual({ ok: false, error: { reason } });
		expect(invitationRepository.saved).toHaveLength(0);
	});

	it("refuses cancellation without invite permission", async () => {
		const { cancel } = setup();
		const result = await cancel({
			actor: { ...actor, grants: [] },
			invitationId: "invitation-a",
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
