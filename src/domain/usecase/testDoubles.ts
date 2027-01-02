import {
	type SignInAttemptState,
	reserveSignInAttempt,
} from "../entity/signInAttempt";
import type { SignInAttemptRepository } from "./adapter-interface/repository/SignInAttemptRepository";
import type { Invitation } from "../entity/invitation";
import type { Organization } from "../entity/organization";
import type { PermissionGrant } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { RoleOrganization } from "../entity/roleOrganization";
import type { RolePermission } from "../entity/rolePermission";
import type { Tenant } from "../entity/tenant";
import type { TenantUser } from "../entity/tenantUser";
import type { TenantUserOrganization } from "../entity/tenantUserOrganization";
import type { TenantUserRole } from "../entity/tenantUserRole";
import type { Timestamp } from "../entity/timestamp";
import type { User } from "../entity/user";
import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { PasswordHasher } from "./adapter-interface/external/PasswordHasher";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type {
	InvitationRecord,
	InvitationRepository,
} from "./adapter-interface/repository/InvitationRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type {
	Session,
	SessionRepository,
} from "./adapter-interface/repository/SessionRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";

export class FixedClock implements Clock {
	constructor(private readonly current: Timestamp) {}

	now(): Timestamp {
		return this.current;
	}
}

export class SequenceIdGenerator implements IdGenerator {
	private next = 1;

	generate(): string {
		const id = `id-${this.next}`;
		this.next += 1;
		return id;
	}
}

export class SequenceTokenGenerator implements TokenGenerator {
	private next = 1;

	generate(): string {
		const token = `token-${this.next}`;
		this.next += 1;
		return token;
	}
}

export class PrefixTokenHasher implements TokenHasher {
	async hash(token: string): Promise<string> {
		return `hash(${token})`;
	}
}

export class PrefixPasswordHasher implements PasswordHasher {
	async hash(password: string): Promise<string> {
		return `pw(${password})`;
	}

	async verify(password: string, passwordHash: string): Promise<boolean> {
		return passwordHash === `pw(${password})`;
	}
}

export class InMemoryUserRepository implements UserRepository {
	readonly users = new Map<string, User>();

	async findById(userId: string): Promise<User | null> {
		return this.users.get(userId) ?? null;
	}

	async findByEmail(email: string): Promise<User | null> {
		return (
			[...this.users.values()].find((user) => user.email === email) ?? null
		);
	}

	async save(user: User): Promise<void> {
		this.users.set(user.id, user);
	}
}

export class InMemoryTenantRepository implements TenantRepository {
	readonly tenants = new Map<string, Tenant>();

	async findById(tenantId: string): Promise<Tenant | null> {
		return this.tenants.get(tenantId) ?? null;
	}

	async findAll(): Promise<readonly Tenant[]> {
		return [...this.tenants.values()];
	}

	async save(tenant: Tenant): Promise<void> {
		this.tenants.set(tenant.id, tenant);
	}
}

export class InMemoryTenantUserRepository implements TenantUserRepository {
	readonly tenantUsers = new Map<string, TenantUser>();

	async findById(
		tenantId: string,
		tenantUserId: string,
	): Promise<TenantUser | null> {
		const found = this.tenantUsers.get(tenantUserId);
		return found !== undefined && found.tenantId === tenantId ? found : null;
	}

	async findByUser(
		tenantId: string,
		userId: string,
	): Promise<TenantUser | null> {
		return (
			[...this.tenantUsers.values()].find(
				(tenantUser) =>
					tenantUser.tenantId === tenantId && tenantUser.userId === userId,
			) ?? null
		);
	}

	async findAllByUser(userId: string): Promise<readonly TenantUser[]> {
		return [...this.tenantUsers.values()].filter(
			(tenantUser) => tenantUser.userId === userId,
		);
	}

	async findAllByTenant(tenantId: string): Promise<readonly TenantUser[]> {
		return [...this.tenantUsers.values()].filter(
			(tenantUser) => tenantUser.tenantId === tenantId,
		);
	}

	async save(tenantUser: TenantUser): Promise<void> {
		this.tenantUsers.set(tenantUser.id, tenantUser);
	}
}

export class InMemoryOrganizationRepository implements OrganizationRepository {
	readonly organizations = new Map<string, Organization>();
	readonly activeMemberCounts = new Map<string, number>();

	async findById(
		tenantId: string,
		organizationId: string,
	): Promise<Organization | null> {
		const found = this.organizations.get(organizationId);
		return found !== undefined && found.tenantId === tenantId ? found : null;
	}

	async findByTenant(tenantId: string): Promise<readonly Organization[]> {
		return [...this.organizations.values()].filter(
			(organization) => organization.tenantId === tenantId,
		);
	}

	async findActiveMemberCountsByTenant(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		const counts = new Map<string, number>();
		for (const [organizationId, count] of this.activeMemberCounts) {
			if (this.organizations.get(organizationId)?.tenantId === tenantId) {
				counts.set(organizationId, count);
			}
		}
		return counts;
	}

	async save(organization: Organization): Promise<void> {
		this.organizations.set(organization.id, organization);
	}
}

export class InMemoryRoleRepository implements RoleRepository {
	readonly permissions = new Map<string, readonly RolePermission[]>();
	readonly roleOrganizations = new Map<string, readonly RoleOrganization[]>();

	async countAssignments(_roleId: string): Promise<number> {
		return 0;
	}

	async findByTenant(tenantId: string): Promise<readonly Role[]> {
		return [...this.roles.values()].filter(
			(role) => role.tenantId === tenantId,
		);
	}

	async findPermissions(roleId: string): Promise<readonly RolePermission[]> {
		return this.permissions.get(roleId) ?? [];
	}

	async findRoleOrganizations(
		roleId: string,
	): Promise<readonly RoleOrganization[]> {
		return this.roleOrganizations.get(roleId) ?? [];
	}

	async saveDefinition(
		role: Role,
		permissions: readonly RolePermission[],
		roleOrganizations: readonly RoleOrganization[],
	): Promise<void> {
		this.roles.set(role.id, role);
		this.permissions.set(role.id, permissions);
		this.roleOrganizations.set(role.id, roleOrganizations);
	}

	async findActiveMemberCountsByTenant(
		_tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		return new Map();
	}

	readonly roles = new Map<string, Role>();

	async findById(roleId: string): Promise<Role | null> {
		return this.roles.get(roleId) ?? null;
	}

	async save(role: Role): Promise<void> {
		this.roles.set(role.id, role);
	}

	async delete(roleId: string): Promise<void> {
		this.roles.delete(roleId);
	}
}

export class InMemoryInvitationRepository implements InvitationRepository {
	readonly records = new Map<string, InvitationRecord>();

	async findByTokenHash(tokenHash: string): Promise<InvitationRecord | null> {
		return (
			[...this.records.values()].find(
				(record) => record.invitation.tokenHash === tokenHash,
			) ?? null
		);
	}

	async findById(
		tenantId: string,
		invitationId: string,
	): Promise<InvitationRecord | null> {
		const record = this.records.get(invitationId);
		return record !== undefined && record.invitation.tenantId === tenantId
			? record
			: null;
	}

	async findByTenant(tenantId: string): Promise<readonly InvitationRecord[]> {
		return [...this.records.values()].filter(
			(record) => record.invitation.tenantId === tenantId,
		);
	}

	async save(record: InvitationRecord): Promise<void> {
		this.records.set(record.invitation.id, record);
	}
}

export class InMemorySignInAttemptRepository
	implements SignInAttemptRepository
{
	readonly states = new Map<string, SignInAttemptState>();

	async reserveAttempt(email: string, now: string): Promise<boolean> {
		const state = reserveSignInAttempt(
			this.states.get(email) ?? null,
			email,
			now,
		);
		if (state === null) return false;
		this.states.set(email, state);
		return true;
	}

	async deleteByEmail(email: string): Promise<void> {
		this.states.delete(email);
	}
}

export class InMemorySessionRepository implements SessionRepository {
	readonly sessions = new Map<string, Session>();

	async findByTokenHash(tokenHash: string): Promise<Session | null> {
		return (
			[...this.sessions.values()].find(
				(session) => session.tokenHash === tokenHash,
			) ?? null
		);
	}

	async save(session: Session): Promise<void> {
		this.sessions.set(session.id, session);
	}

	async delete(sessionId: string): Promise<void> {
		this.sessions.delete(sessionId);
	}

	async deleteByUserExcept(
		userId: string,
		keepSessionId: string | null,
	): Promise<void> {
		for (const session of [...this.sessions.values()]) {
			if (session.userId === userId && session.id !== keepSessionId) {
				this.sessions.delete(session.id);
			}
		}
	}
}

export class InMemoryPermissionGrantRepository
	implements PermissionGrantRepository
{
	constructor(
		private readonly grantsByTenantUser: Map<
			string,
			readonly PermissionGrant[]
		> = new Map(),
	) {}

	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly PermissionGrant[]> {
		return this.grantsByTenantUser.get(`${tenantId}/${tenantUserId}`) ?? [];
	}
}

export class InMemoryTenantUserRoleRepository
	implements TenantUserRoleRepository
{
	readonly rows: TenantUserRole[] = [];

	async save(row: TenantUserRole): Promise<void> {
		this.rows.push(row);
	}

	async findByTenant(tenantId: string): Promise<readonly TenantUserRole[]> {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}

	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserRole[]> {
		return this.rows.filter(
			(row) => row.tenantId === tenantId && row.tenantUserId === tenantUserId,
		);
	}

	async replaceForTenantUser(
		tenantId: string,
		tenantUserId: string,
		roles: readonly TenantUserRole[],
	): Promise<void> {
		const kept = this.rows.filter(
			(row) => row.tenantId !== tenantId || row.tenantUserId !== tenantUserId,
		);
		this.rows.splice(0, this.rows.length, ...kept, ...roles);
	}
}

export class InMemoryTenantUserOrganizationRepository
	implements TenantUserOrganizationRepository
{
	readonly rows: TenantUserOrganization[] = [];

	async save(row: TenantUserOrganization): Promise<void> {
		this.rows.push(row);
	}

	async findByTenant(
		tenantId: string,
	): Promise<readonly TenantUserOrganization[]> {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}

	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserOrganization[]> {
		return this.rows.filter(
			(row) => row.tenantId === tenantId && row.tenantUserId === tenantUserId,
		);
	}

	async findByTenantUserIds(
		tenantUserIds: readonly string[],
	): Promise<readonly TenantUserOrganization[]> {
		return this.rows.filter((row) => tenantUserIds.includes(row.tenantUserId));
	}

	async replaceForTenantUser(
		tenantId: string,
		tenantUserId: string,
		rows: readonly TenantUserOrganization[],
	): Promise<void> {
		const kept = this.rows.filter(
			(row) => row.tenantId !== tenantId || row.tenantUserId !== tenantUserId,
		);
		this.rows.splice(0, this.rows.length, ...kept, ...rows);
	}
}

export const invitationFixture = (
	overrides: Partial<Invitation> = {},
): Invitation => ({
	id: "invitation-1",
	tenantId: "tenant-a",
	email: "invitee@example.com",
	tokenHash: "hash(token-invite)",
	expiresAt: "2027-01-08T00:00:00.000Z",
	cancelledAt: null,
	usedAt: null,
	...overrides,
});

const notUsedByThisTest = async (): Promise<never> => {
	throw new Error("not used by this test");
};

export const notUsedStyleGuideUploadMethods = {
	deleteReferenceVideo: notUsedByThisTest,
	deleteReferenceVideoUploadSession: notUsedByThisTest,
	findReferenceVideoUploadSession: notUsedByThisTest,
	saveReferenceVideoUploadSession: notUsedByThisTest,
};

export const notUsedFileStreamMethods = {
	head: notUsedByThisTest,
	openStream: notUsedByThisTest,
};
