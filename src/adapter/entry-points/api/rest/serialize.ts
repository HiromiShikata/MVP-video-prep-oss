import type { Tenant } from "../../../../domain/entity/tenant";
import type { User } from "../../../../domain/entity/user";
import type { InvitationState } from "../../../../domain/entity/invitation";
import type { InvitationRecord } from "../../../../domain/usecase/adapter-interface/repository/InvitationRepository";

// Responses never carry password or token hashes.
export const userView = (user: User) => ({
	id: user.id,
	email: user.email,
	name: user.name,
	displayLanguage: user.displayLanguage,
	accountKind: user.accountKind,
});

export const profileUserView = (user: User) => ({
	id: user.id,
	email: user.email,
	name: user.name,
	accountKind: user.accountKind,
});

export const tenantView = (tenant: Tenant) => ({
	id: tenant.id,
	name: tenant.name,
	status: tenant.status,
	sourceMediaRetentionDays: tenant.sourceMediaRetentionDays,
	createdAt: tenant.createdAt,
});

export const invitationView = (
	record: InvitationRecord,
	state: InvitationState,
) => ({
	id: record.invitation.id,
	tenantId: record.invitation.tenantId,
	email: record.invitation.email,
	expiresAt: record.invitation.expiresAt,
	cancelledAt: record.invitation.cancelledAt,
	usedAt: record.invitation.usedAt,
	roleId: record.assignment.roleId,
	organizationIds: record.assignment.organizationIds,
	state,
});

export const acceptUrl = (requestUrl: string, token: string): string =>
	`${new URL(requestUrl).origin}/invitations/accept?token=${encodeURIComponent(token)}`;
