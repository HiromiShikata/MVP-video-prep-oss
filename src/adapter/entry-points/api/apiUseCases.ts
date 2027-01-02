import { WebCryptoIdGenerator } from "../../external/WebCryptoIdGenerator";
import { WebCryptoPasswordHasher } from "../../external/WebCryptoPasswordHasher";
import { WebCryptoTokenGenerator } from "../../external/WebCryptoTokenGenerator";
import { WebCryptoTokenHasher } from "../../external/WebCryptoTokenHasher";
import { JavaScriptDateClock } from "../../external/JavaScriptDateClock";
import { D1InvitationRepository } from "../../repository/d1/D1InvitationRepository";
import { D1OrganizationRepository } from "../../repository/d1/D1OrganizationRepository";
import { D1PermissionGrantRepository } from "../../repository/d1/D1PermissionGrantRepository";
import { D1RoleRepository } from "../../repository/d1/D1RoleRepository";
import { D1SignInAttemptRepository } from "../../repository/d1/D1SignInAttemptRepository";
import { D1SessionRepository } from "../../repository/d1/D1SessionRepository";
import { D1TenantRepository } from "../../repository/d1/D1TenantRepository";
import { D1TenantUserOrganizationRepository } from "../../repository/d1/D1TenantUserOrganizationRepository";
import { D1TenantUserRepository } from "../../repository/d1/D1TenantUserRepository";
import { D1TenantUserRoleRepository } from "../../repository/d1/D1TenantUserRoleRepository";
import { D1UserRepository } from "../../repository/d1/D1UserRepository";
import { D1UserOrganizationImportRepository } from "../../repository/d1/D1UserOrganizationImportRepository";
import { InvitationAcceptanceCreateUseCase } from "../../../domain/usecase/invitationAcceptanceCreateUseCase";
import { InvitationCreateUseCase } from "../../../domain/usecase/invitationCreateUseCase";
import { InvitationGetUseCase } from "../../../domain/usecase/invitationGetUseCase";
import { InvitationListUseCase } from "../../../domain/usecase/invitationListUseCase";
import { PermissionActorGetUseCase } from "../../../domain/usecase/permissionActorGetUseCase";
import { ProfilePasswordUpdateUseCase } from "../../../domain/usecase/profilePasswordUpdateUseCase";
import { ProfileUpdateUseCase } from "../../../domain/usecase/profileUpdateUseCase";
import { SessionCreateUseCase } from "../../../domain/usecase/sessionCreateUseCase";
import { SessionDeleteUseCase } from "../../../domain/usecase/sessionDeleteUseCase";
import { SessionGetUseCase } from "../../../domain/usecase/sessionGetUseCase";
import { SessionSummaryGetUseCase } from "../../../domain/usecase/sessionSummaryGetUseCase";
import { TenantCreateUseCase } from "../../../domain/usecase/tenantCreateUseCase";
import { TenantGetUseCase } from "../../../domain/usecase/tenantGetUseCase";
import { TenantListUseCase } from "../../../domain/usecase/tenantListUseCase";
import { TenantUpdateUseCase } from "../../../domain/usecase/tenantUpdateUseCase";
import { OrganizationCreateUseCase } from "../../../domain/usecase/organizationCreateUseCase";
import { OrganizationListUseCase } from "../../../domain/usecase/organizationListUseCase";
import { OrganizationUpdateUseCase } from "../../../domain/usecase/organizationUpdateUseCase";
import { RoleCreateUseCase } from "../../../domain/usecase/roleCreateUseCase";
import { RoleListUseCase } from "../../../domain/usecase/roleListUseCase";
import { RoleUpdateUseCase } from "../../../domain/usecase/roleUpdateUseCase";
import { RoleDeleteUseCase } from "../../../domain/usecase/roleDeleteUseCase";
import { RoleGetUseCase } from "../../../domain/usecase/roleGetUseCase";
import { UserListUseCase } from "../../../domain/usecase/userListUseCase";
import { UserUpdateUseCase } from "../../../domain/usecase/userUpdateUseCase";
import { UserImportCreateUseCase } from "../../../domain/usecase/userImportCreateUseCase";
import { D1InvitationAcceptanceRepository } from "../../repository/d1/D1InvitationAcceptanceRepository";
import { InvitationCancelUseCase } from "../../../domain/usecase/invitationCancelUseCase";

export const buildApiUseCases = (db: D1Database) => {
	const clock = new JavaScriptDateClock();
	const idGenerator = new WebCryptoIdGenerator();
	const tokenGenerator = new WebCryptoTokenGenerator();
	const tokenHasher = new WebCryptoTokenHasher();
	const passwordHasher = new WebCryptoPasswordHasher();
	const tenantRepository = new D1TenantRepository(db);
	const userRepository = new D1UserRepository(db);
	const tenantUserRepository = new D1TenantUserRepository(db);
	const organizationRepository = new D1OrganizationRepository(db);
	const roleRepository = new D1RoleRepository(db);
	const invitationRepository = new D1InvitationRepository(db);
	const invitationAcceptanceRepository = new D1InvitationAcceptanceRepository(
		db,
	);
	const sessionRepository = new D1SessionRepository(db);
	const signInAttemptRepository = new D1SignInAttemptRepository(db);
	const permissionGrantRepository = new D1PermissionGrantRepository(db);
	const tenantUserRoleRepository = new D1TenantUserRoleRepository(db);
	const tenantUserOrganizationRepository =
		new D1TenantUserOrganizationRepository(db);
	const userOrganizationImportRepository =
		new D1UserOrganizationImportRepository(db);
	const sessionDependencies = {
		sessionRepository,
		tokenGenerator,
		tokenHasher,
		idGenerator,
		clock,
	};
	return {
		sessionCreate: SessionCreateUseCase({
			userRepository,
			passwordHasher,
			signInAttemptRepository,
			tenantUserRepository,
			...sessionDependencies,
		}),
		sessionGet: SessionGetUseCase({
			sessionRepository,
			userRepository,
			tokenHasher,
			clock,
		}),
		sessionSummaryGet: SessionSummaryGetUseCase({
			tenantUserRepository,
			tenantRepository,
			permissionGrantRepository,
		}),
		sessionDelete: SessionDeleteUseCase({ sessionRepository, tokenHasher }),
		profileUpdate: ProfileUpdateUseCase({ userRepository }),
		profilePasswordUpdate: ProfilePasswordUpdateUseCase({
			userRepository,
			passwordHasher,
			sessionRepository,
		}),
		permissionActorGet: PermissionActorGetUseCase({
			tenantRepository,
			tenantUserRepository,
			permissionGrantRepository,
		}),
		tenantCreate: TenantCreateUseCase({
			tenantRepository,
			roleRepository,
			invitationRepository,
			idGenerator,
			tokenGenerator,
			tokenHasher,
			clock,
		}),
		tenantList: TenantListUseCase({ tenantRepository, tenantUserRepository }),
		tenantGet: TenantGetUseCase({ tenantRepository }),
		tenantUpdate: TenantUpdateUseCase({ tenantRepository }),
		invitationCreate: InvitationCreateUseCase({
			invitationRepository,
			roleRepository,
			organizationRepository,
			idGenerator,
			tokenGenerator,
			tokenHasher,
			clock,
		}),
		invitationList: InvitationListUseCase({ invitationRepository, clock }),
		invitationGet: InvitationGetUseCase({
			invitationRepository,
			tenantRepository,
			userRepository,
			tokenHasher,
			clock,
		}),
		invitationAcceptanceCreate: InvitationAcceptanceCreateUseCase({
			invitationRepository,
			invitationAcceptanceRepository,
			tenantRepository,
			userRepository,
			tenantUserRepository,
			roleRepository,
			organizationRepository,
			sessionRepository,
			signInAttemptRepository,
			passwordHasher,
			tokenGenerator,
			tokenHasher,
			idGenerator,
			clock,
		}),
		invitationCancel: InvitationCancelUseCase({ invitationRepository, clock }),
		organizationList: OrganizationListUseCase({ organizationRepository }),
		organizationCreate: OrganizationCreateUseCase({
			organizationRepository,
			idGenerator,
		}),
		organizationUpdate: OrganizationUpdateUseCase({ organizationRepository }),
		roleList: RoleListUseCase({ roleRepository }),
		roleGet: RoleGetUseCase({ roleRepository }),
		roleCreate: RoleCreateUseCase({
			roleRepository,
			organizationRepository,
			idGenerator,
		}),
		roleUpdate: RoleUpdateUseCase({ roleRepository, organizationRepository }),
		roleDelete: RoleDeleteUseCase({ roleRepository }),
		userList: UserListUseCase({
			tenantUserRepository,
			userRepository,
			tenantUserRoleRepository,
			tenantUserOrganizationRepository,
			roleRepository,
		}),
		userUpdate: UserUpdateUseCase({
			tenantUserRepository,
			userRepository,
			roleRepository,
			organizationRepository,
			tenantUserRoleRepository,
			tenantUserOrganizationRepository,
			idGenerator,
			sessionRepository,
		}),
		userImportCreate: UserImportCreateUseCase({
			tenantUserRepository,
			userRepository,
			organizationRepository,
			userOrganizationImportRepository,
			roleRepository,
			idGenerator,
			tokenHasher,
			tokenGenerator,
			clock,
		}),
	};
};

export type ApiUseCases = ReturnType<typeof buildApiUseCases>;
