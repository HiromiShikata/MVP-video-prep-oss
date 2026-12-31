import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import type { User } from "../entity/user";
import type { TenantUser } from "../entity/tenantUser";
import type { TenantUserOrganization } from "../entity/tenantUserOrganization";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { UserOrganizationImportRepository } from "./adapter-interface/repository/UserOrganizationImportRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { Clock } from "./adapter-interface/external/Clock";
import {
	validateOrganizationImportCsv,
	validateUserImportCsv,
	type UserOrganizationImport,
} from "../entity/userOrganizationImport";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
export const UserImportCreateUseCase =
	(d: {
		tenantUserRepository: TenantUserRepository;
		userRepository: UserRepository;
		organizationRepository: OrganizationRepository;
		tenantUserOrganizationRepository: TenantUserOrganizationRepository;
		userOrganizationImportRepository: UserOrganizationImportRepository;
		idGenerator: IdGenerator;
		tokenHasher: TokenHasher;
		clock: Clock;
	}) =>
	async (input: {
		actor: PermissionActor;
		kind: "users" | "organizations";
		csvText: string;
	}): Promise<
		DomainResult<
			{ record: UserOrganizationImport; registeredCount: number },
			{
				reason: string;
				rowErrors?: readonly { lineNumber: number; reason: string }[];
			}
		>
	> => {
		const organizations = await d.organizationRepository.findByTenant(
			input.actor.tenantId,
		);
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
			operation: "import",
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
		const rowErrors: { lineNumber: number; reason: string }[] = [];
		if (input.kind === "organizations") {
			const names = new Set(organizations.map((row) => row.name));
			for (const row of parsed.value as readonly import("../entity/userOrganizationImport").OrganizationImportRow[])
				if (names.has(row.name))
					rowErrors.push({
						lineNumber: row.lineNumber,
						reason: "name_already_exists",
					});
		} else {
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
		}
		if (rowErrors.length) return fail({ reason: "csv_invalid", rowErrors });
		const newOrganizations: Organization[] = [];
		const users: User[] = [];
		const tenantUsers: TenantUser[] = [];
		const tenantUserOrganizations: TenantUserOrganization[] = [];
		if (input.kind === "organizations") {
			for (const row of parsed.value as readonly import("../entity/userOrganizationImport").OrganizationImportRow[])
				newOrganizations.push({
					id: d.idGenerator.generate(),
					tenantId: input.actor.tenantId,
					name: row.name,
					status: "active",
				});
		} else {
			for (const row of userRows) {
				const existing = await d.userRepository.findByEmail(row.email);
				const user = existing ?? {
					id: d.idGenerator.generate(),
					email: row.email,
					name: row.name,
					displayLanguage: row.displayLanguage,
					passwordHash: null,
					accountKind: "member" as const,
				};
				if (!existing) users.push(user);
				const membership = {
					id: d.idGenerator.generate(),
					tenantId: input.actor.tenantId,
					userId: user.id,
					status: "active" as const,
				};
				tenantUsers.push(membership);
				const organization = organizations.find(
					(item) => item.name === row.organizationName,
				);
				if (organization)
					tenantUserOrganizations.push({
						id: d.idGenerator.generate(),
						tenantId: input.actor.tenantId,
						tenantUserId: membership.id,
						organizationId: organization.id,
					});
			}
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
			organizations: newOrganizations,
			users,
			tenantUsers,
			tenantUserOrganizations,
		});
		return succeed({ record, registeredCount: parsed.value.length });
	};
