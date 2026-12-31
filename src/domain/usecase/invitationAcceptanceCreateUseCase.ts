import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { PasswordHasher } from "./adapter-interface/external/PasswordHasher";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { InvitationRepository } from "./adapter-interface/repository/InvitationRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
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
import type { DisplayLanguage, User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";
import {
	issueSession,
	type IssuedSession,
	type SessionIssueDependencies,
} from "./sessionIssue";
import {
	judgeUserPassword,
	type UserPasswordPolicyError,
} from "./userPasswordPolicy";

export type InvitationAcceptanceCreateUseCaseDependencies = {
	invitationRepository: InvitationRepository;
	tenantRepository: TenantRepository;
	userRepository: UserRepository;
	tenantUserRepository: TenantUserRepository;
	tenantUserRoleRepository: TenantUserRoleRepository;
	tenantUserOrganizationRepository: TenantUserOrganizationRepository;
	roleRepository: RoleRepository;
	organizationRepository: OrganizationRepository;
	sessionRepository: SessionRepository;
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
	displayLanguage: DisplayLanguage;
};

export type InvitationAcceptanceCreateOutput = IssuedSession & { user: User };

export type InvitationAcceptanceCreateError =
	| InvitationAcceptanceError
	| { reason: "invitation_not_found" | "tenant_not_found" | "tenant_suspended" }
	| {
			reason:
				| "name_empty"
				| "password_mismatch"
				| "already_member"
				| "suspended_user";
	  }
	| { reason: "role_not_found" | "organization_not_found" }
	| UserPasswordPolicyError
	| TenantUserRoleError
	| TenantUserOrganizationError;

export const InvitationAcceptanceCreateUseCase =
	(dependencies: InvitationAcceptanceCreateUseCaseDependencies) =>
	async (
		input: InvitationAcceptanceCreateInput,
	): Promise<
		DomainResult<
			InvitationAcceptanceCreateOutput,
			InvitationAcceptanceCreateError
		>
	> => {
		const record = await dependencies.invitationRepository.findByTokenHash(
			await dependencies.tokenHasher.hash(input.token),
		);
		if (record === null) {
			return fail({ reason: "invitation_not_found" });
		}
		const now = dependencies.clock.now();
		const judged = judgeInvitationAcceptance(record.invitation, now);
		if (!judged.ok) {
			return fail(judged.error);
		}
		const { invitation, assignment } = record;
		const tenant = await dependencies.tenantRepository.findById(
			invitation.tenantId,
		);
		if (tenant === null) {
			return fail({ reason: "tenant_not_found" });
		}
		if (tenant.status === "suspended") {
			return fail({ reason: "tenant_suspended" });
		}
		const role = await dependencies.roleRepository.findById(assignment.roleId);
		if (role === null || role.tenantId !== tenant.id) {
			return fail({ reason: "role_not_found" });
		}
		for (const organizationId of assignment.organizationIds) {
			const organization = await dependencies.organizationRepository.findById(
				tenant.id,
				organizationId,
			);
			if (organization === null) {
				return fail({ reason: "organization_not_found" });
			}
		}

		const user = await resolveAcceptingUser(
			dependencies,
			input,
			invitation.email,
		);
		if (!user.ok) {
			return fail(user.error);
		}
		const membership = await dependencies.tenantUserRepository.findByUser(
			tenant.id,
			user.value.id,
		);
		if (membership !== null && membership.status === "suspended") {
			return fail({ reason: "suspended_user" });
		}
		if (membership !== null) {
			return fail({ reason: "already_member" });
		}
		const tenantUser: TenantUser = {
			id: dependencies.idGenerator.generate(),
			tenantId: tenant.id,
			userId: user.value.id,
			status: "active",
		};
		await dependencies.tenantUserRepository.save(tenantUser);

		const tenantUserRole = assignTenantUserRole(
			dependencies.idGenerator.generate(),
			tenantUser,
			role,
		);
		if (!tenantUserRole.ok) {
			return fail(tenantUserRole.error);
		}
		await dependencies.tenantUserRoleRepository.save(tenantUserRole.value);

		for (const organizationId of assignment.organizationIds) {
			const organization = await dependencies.organizationRepository.findById(
				tenant.id,
				organizationId,
			);
			if (organization === null) {
				return fail({ reason: "organization_not_found" });
			}
			const membershipOrganization = assignTenantUserOrganization(
				dependencies.idGenerator.generate(),
				tenantUser,
				organization,
			);
			if (!membershipOrganization.ok) {
				return fail(membershipOrganization.error);
			}
			await dependencies.tenantUserOrganizationRepository.save(
				membershipOrganization.value,
			);
		}

		await dependencies.invitationRepository.save({
			invitation: { ...invitation, usedAt: now },
			assignment,
		});
		const issued = await issueSession(
			sessionDependencies(dependencies),
			user.value.id,
		);
		return succeed({ ...issued, user: user.value });
	};

const sessionDependencies = (
	dependencies: InvitationAcceptanceCreateUseCaseDependencies,
): SessionIssueDependencies => ({
	sessionRepository: dependencies.sessionRepository,
	tokenGenerator: dependencies.tokenGenerator,
	tokenHasher: dependencies.tokenHasher,
	idGenerator: dependencies.idGenerator,
	clock: dependencies.clock,
});

const resolveAcceptingUser = async (
	dependencies: InvitationAcceptanceCreateUseCaseDependencies,
	input: InvitationAcceptanceCreateInput,
	email: string,
): Promise<DomainResult<User, InvitationAcceptanceCreateError>> => {
	const existing = await dependencies.userRepository.findByEmail(email);
	if (existing !== null) {
		const matches =
			existing.passwordHash !== null &&
			(await dependencies.passwordHasher.verify(
				input.password,
				existing.passwordHash,
			));
		return matches ? succeed(existing) : fail({ reason: "password_mismatch" });
	}
	const name = input.name.trim();
	if (name === "") {
		return fail({ reason: "name_empty" });
	}
	const password = judgeUserPassword(input.password);
	if (!password.ok) {
		return fail(password.error);
	}
	const created: User = {
		id: dependencies.idGenerator.generate(),
		email,
		name,
		displayLanguage: input.displayLanguage,
		passwordHash: await dependencies.passwordHasher.hash(password.value),
		accountKind: "member",
	};
	await dependencies.userRepository.save(created);
	return succeed(created);
};
