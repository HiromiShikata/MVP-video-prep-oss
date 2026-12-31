import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { PasswordHasher } from "./adapter-interface/external/PasswordHasher";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { InvitationAcceptanceRepository } from "./adapter-interface/repository/InvitationAcceptanceRepository";
import type { InvitationRepository } from "./adapter-interface/repository/InvitationRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import {
	assignTenantUserOrganization,
	type TenantUserOrganizationError,
} from "../entity/tenantUserOrganization";
import {
	assignTenantUserRole,
	type TenantUserRoleError,
} from "../entity/tenantUserRole";
import {
	judgeInvitationAcceptance,
	type InvitationAcceptanceError,
} from "../entity/invitation";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import type { SignInAttemptRepository } from "./adapter-interface/repository/SignInAttemptRepository";
import { recordSignInFailure, signInGate } from "../entity/signInAttempt";
import { addSecondsToTimestamp } from "../entity/timestamp";
import { type DomainResult, fail, succeed } from "../result";
import {
	judgeUserPassword,
	type UserPasswordPolicyError,
} from "./userPasswordPolicy";

export type InvitationAcceptanceCreateUseCaseDependencies = {
	invitationRepository: InvitationRepository;
	invitationAcceptanceRepository: InvitationAcceptanceRepository;
	tenantRepository: TenantRepository;
	userRepository: UserRepository;
	tenantUserRepository: TenantUserRepository;
	tenantUserRoleRepository?: unknown;
	tenantUserOrganizationRepository?: unknown;
	roleRepository: RoleRepository;
	organizationRepository: OrganizationRepository;
	sessionRepository: SessionRepository;
	signInAttemptRepository: SignInAttemptRepository;
	passwordHasher: PasswordHasher;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	idGenerator: IdGenerator;
	clock: Clock;
};
export type InvitationAcceptanceCreateInput = {
	token: string;
	name: string;
	password: string;
};
export type InvitationAcceptanceCreateOutput = {
	session: {
		id: string;
		userId: string;
		tokenHash: string;
		expiresAt: string;
		createdAt: string;
	};
	token: string;
	user: User;
};
export type InvitationAcceptanceCreateError =
	| InvitationAcceptanceError
	| {
			reason:
				| "invitation_not_found"
				| "tenant_not_found"
				| "tenant_suspended"
				| "name_empty"
				| "password_mismatch"
				| "already_member"
				| "suspended_user"
				| "too_many_sign_in_attempts";
	  }
	| { reason: "role_not_found" | "organization_not_found" }
	| UserPasswordPolicyError
	| TenantUserRoleError
	| TenantUserOrganizationError;

export const InvitationAcceptanceCreateUseCase =
	(d: InvitationAcceptanceCreateUseCaseDependencies) =>
	async (
		input: InvitationAcceptanceCreateInput,
	): Promise<
		DomainResult<
			InvitationAcceptanceCreateOutput,
			InvitationAcceptanceCreateError
		>
	> => {
		const record = await d.invitationRepository.findByTokenHash(
			await d.tokenHasher.hash(input.token),
		);
		if (record === null) return fail({ reason: "invitation_not_found" });
		const now = d.clock.now();
		const judged = judgeInvitationAcceptance(record.invitation, now);
		if (!judged.ok) return fail(judged.error);
		const { invitation, assignment } = record;
		const tenant = await d.tenantRepository.findById(invitation.tenantId);
		if (tenant === null) return fail({ reason: "tenant_not_found" });
		if (tenant.status === "suspended")
			return fail({ reason: "tenant_suspended" });
		const role = await d.roleRepository.findById(assignment.roleId);
		if (role === null || role.tenantId !== tenant.id)
			return fail({ reason: "role_not_found" });
		const organizations = [];
		for (const organizationId of assignment.organizationIds) {
			const organization = await d.organizationRepository.findById(
				tenant.id,
				organizationId,
			);
			if (organization === null)
				return fail({ reason: "organization_not_found" });
			organizations.push(organization);
		}
		const existing = await d.userRepository.findByEmail(invitation.email);
		let user: User;
		let newUser: User | null = null;
		let passwordUpdate: { userId: string; passwordHash: string } | null = null;
		if (existing !== null) {
			if (existing.passwordHash === null) {
				const password = judgeUserPassword(input.password);
				if (!password.ok) return fail(password.error);
				const passwordHash = await d.passwordHasher.hash(password.value);
				user = { ...existing, passwordHash };
				passwordUpdate = { userId: existing.id, passwordHash };
			} else {
				const attempt = await d.signInAttemptRepository.findByEmail(
					existing.email,
				);
				if (signInGate(attempt, now).kind === "locked")
					return fail({ reason: "too_many_sign_in_attempts" });
				if (
					!(await d.passwordHasher.verify(
						input.password,
						existing.passwordHash,
					))
				) {
					await d.signInAttemptRepository.save(
						recordSignInFailure(attempt, existing.email, now),
					);
					return fail({ reason: "password_mismatch" });
				}
				await d.signInAttemptRepository.deleteByEmail(existing.email);
				user = existing;
			}
		} else {
			const name = input.name.trim();
			if (name === "") return fail({ reason: "name_empty" });
			const password = judgeUserPassword(input.password);
			if (!password.ok) return fail(password.error);
			const passwordHash = await d.passwordHasher.hash(password.value);
			user = {
				id: d.idGenerator.generate(),
				email: invitation.email,
				name,
				displayLanguage: "ja",
				passwordHash,
				accountKind: "member",
			};
			newUser = user;
		}
		const membership = await d.tenantUserRepository.findByUser(
			tenant.id,
			user.id,
		);
		if (membership?.status === "suspended")
			return fail({ reason: "suspended_user" });
		if (membership !== null) return fail({ reason: "already_member" });
		const tenantUser: TenantUser = {
			id: d.idGenerator.generate(),
			tenantId: tenant.id,
			userId: user.id,
			status: "active",
		};
		const tenantUserRole = assignTenantUserRole(
			d.idGenerator.generate(),
			tenantUser,
			role,
		);
		if (!tenantUserRole.ok) return fail(tenantUserRole.error);
		const tenantUserOrganizations = [];
		for (const organization of organizations) {
			const assigned = assignTenantUserOrganization(
				d.idGenerator.generate(),
				tenantUser,
				organization,
			);
			if (!assigned.ok) return fail(assigned.error);
			tenantUserOrganizations.push(assigned.value);
		}
		const token = d.tokenGenerator.generate();
		const expiresAt = addSecondsToTimestamp(now, 60 * 60 * 24 * 30);
		if (!expiresAt.ok) throw new Error(expiresAt.error.reason);
		const session = {
			id: d.idGenerator.generate(),
			userId: user.id,
			tokenHash: await d.tokenHasher.hash(token),
			expiresAt: expiresAt.value,
			createdAt: now,
		};
		const accepted = await d.invitationAcceptanceRepository.acceptBatch({
			invitationId: invitation.id,
			usedAt: now,
			newUser,
			passwordUpdate,
			tenantUser,
			tenantUserRoles: [tenantUserRole.value],
			tenantUserOrganizations,
			session,
		});
		if (accepted === "not_accepted") {
			const current = await d.invitationRepository.findByTokenHash(
				await d.tokenHasher.hash(input.token),
			);
			return fail({
				reason: current?.invitation.cancelledAt !== null ? "cancelled" : "used",
			});
		}
		return succeed({ session, token, user });
	};
