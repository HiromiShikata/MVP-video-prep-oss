import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import type { User } from "../entity/user";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserOrganizationImportRepository } from "./adapter-interface/repository/UserOrganizationImportRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { Clock } from "./adapter-interface/external/Clock";
import type { InvitationRecord } from "./adapter-interface/repository/InvitationRepository";
import {
	validateOrganizationImportCsv,
	validateUserImportCsv,
	type UserOrganizationImport,
} from "../entity/userOrganizationImport";
import { addSecondsToTimestamp } from "../entity/timestamp";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
import {
	effectivePermissionsOfRole,
	requestedPermissionWithinActor,
} from "./permissionWithinActor";

export const UserImportCreateUseCase =
	(d: {
		tenantUserRepository: TenantUserRepository;
		userRepository: UserRepository;
		organizationRepository: OrganizationRepository;
		userOrganizationImportRepository: UserOrganizationImportRepository;
		roleRepository: RoleRepository;
		idGenerator: IdGenerator;
		tokenHasher: TokenHasher;
		tokenGenerator: TokenGenerator;
		clock: Clock;
		tenantUserOrganizationRepository?: unknown;
	}) =>
	async (input: {
		actor: PermissionActor;
		kind: "users" | "organizations";
		roleId: string | null;
		csvText: string;
		dryRun?: boolean;
	}): Promise<
		DomainResult<
			| {
					record: UserOrganizationImport;
					registeredCount: number;
					invitations: readonly {
						invitationId: string;
						email: string;
						token: string;
					}[];
			  }
			| { dryRun: true; rowCount: number },
			{
				reason: string;
				rowErrors?: readonly { lineNumber: number; reason: string }[];
			}
		>
	> => {
		const organizations = await d.organizationRepository.findByTenant(
			input.actor.tenantId,
		);
		if (input.kind === "users") {
			if (input.roleId === null) return fail({ reason: "role_required" });
			const role = await d.roleRepository.findById(input.roleId);
			if (
				role === null ||
				role.tenantId !== input.actor.tenantId ||
				role.kind === "superAdmin"
			)
				return fail({ reason: "role_not_found" });
			const permissions =
				(await d.roleRepository.findPermissions?.(role.id)) ?? [];
			const roleOrganizations =
				(await d.roleRepository.findRoleOrganizations?.(role.id)) ?? [];
			if (
				!effectivePermissionsOfRole(role, permissions, roleOrganizations).every(
					(permission) =>
						requestedPermissionWithinActor(input.actor, permission),
				)
			)
				return fail({ reason: "wider_than_own_permission" });
		}
		const parsed =
			input.kind === "organizations"
				? validateOrganizationImportCsv(input.csvText)
				: validateUserImportCsv(
						input.csvText,
						organizations.map((row) => row.name),
					);
		if (!parsed.ok)
			return fail({ reason: "csv_invalid", rowErrors: parsed.error.rowErrors });
		const userRows =
			parsed.value as readonly import("../entity/userOrganizationImport").UserImportRow[];
		const permission = requirePermission(input.actor, {
			permissionCode: "user_invitation",
			operation: input.kind === "users" ? "import" : "import",
			organizationIds:
				input.kind === "organizations"
					? []
					: userRows.map(
							(row) =>
								organizations.find((org) => org.name === row.organizationName)
									?.id ?? "",
						),
		});
		if (!permission.ok) return fail({ reason: permission.error });
		if (input.kind === "users") {
			const invitePermission = requirePermission(input.actor, {
				permissionCode: "user_invitation",
				operation: "invite",
				organizationIds: userRows.map(
					(row) =>
						organizations.find((org) => org.name === row.organizationName)
							?.id ?? "",
				),
			});
			if (!invitePermission.ok) return fail({ reason: invitePermission.error });
		}
		const rowErrors: { lineNumber: number; reason: string }[] = [];
		if (input.kind === "organizations") {
			const names = new Set(organizations.map((row) => row.name));
			for (const row of parsed.value as readonly import("../entity/userOrganizationImport").OrganizationImportRow[])
				if (names.has(row.name))
					rowErrors.push({
						lineNumber: row.lineNumber,
						reason: "name_already_exists",
					});
		} else
			for (const row of userRows) {
				const user = await d.userRepository.findByEmail(row.email);
				if (
					user &&
					(await d.tenantUserRepository.findByUser(
						input.actor.tenantId,
						user.id,
					))
				)
					rowErrors.push({
						lineNumber: row.lineNumber,
						reason: "already_member",
					});
			}
		if (rowErrors.length > 0) return fail({ reason: "csv_invalid", rowErrors });
		if (input.dryRun === true)
			return succeed({ dryRun: true, rowCount: parsed.value.length });
		const newOrganizations: Organization[] = [];
		const users: User[] = [];
		const invitations: InvitationRecord[] = [];
		const invitationTokens: {
			invitationId: string;
			email: string;
			token: string;
		}[] = [];
		if (input.kind === "organizations")
			for (const row of parsed.value as readonly import("../entity/userOrganizationImport").OrganizationImportRow[])
				newOrganizations.push({
					id: d.idGenerator.generate(),
					tenantId: input.actor.tenantId,
					name: row.name,
					status: "active",
				});
		else
			for (const row of userRows) {
				const existing = await d.userRepository.findByEmail(row.email);
				const user = existing ?? {
					id: d.idGenerator.generate(),
					email: row.email,
					name: row.name.trim(),
					displayLanguage: row.displayLanguage,
					passwordHash: null,
					accountKind: "member" as const,
				};
				if (!existing) users.push(user);
				const organization = organizations.find(
					(item) => item.name === row.organizationName,
				);
				if (!organization) continue;
				const token = d.tokenGenerator.generate();
				const expiresAt = addSecondsToTimestamp(
					d.clock.now(),
					60 * 60 * 24 * 7,
				);
				if (!expiresAt.ok) return fail({ reason: expiresAt.error.reason });
				const invitationId = d.idGenerator.generate();
				invitations.push({
					invitation: {
						id: invitationId,
						tenantId: input.actor.tenantId,
						email: row.email,
						tokenHash: await d.tokenHasher.hash(token),
						expiresAt: expiresAt.value,
						cancelledAt: null,
						usedAt: null,
					},
					assignment: {
						roleId: input.roleId as string,
						organizationIds: [organization.id],
					},
				});
				invitationTokens.push({ invitationId, email: row.email, token });
			}
		const record = {
			id: d.idGenerator.generate(),
			tenantId: input.actor.tenantId,
			fileKey: await d.tokenHasher.hash(input.csvText),
			status: "registered" as const,
			importedAt: d.clock.now(),
		};
		await d.userOrganizationImportRepository.registerBatch({
			record,
			kind: input.kind,
			organizations: newOrganizations,
			users,
			invitations,
		});
		return succeed({
			record,
			registeredCount: parsed.value.length,
			invitations: invitationTokens,
		});
	};
