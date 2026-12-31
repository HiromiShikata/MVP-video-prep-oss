import type { ApiClient, ApiListResponse } from "./apiClient";
import { browserApiClient } from "./browserApiClient";
import { useApiResource } from "./useApiResource";

/**
 * The records the tenant management API answers with (`src/adapter/entry-points/api/rest`).
 * Every screen reads these shapes, so they are defined once here.
 */

export type ApiMembershipStatus = "active" | "suspended";

/** `GET /api/tenants/{tenantId}/users` item: `id` is the tenant user id. */
export type TenantUserRecord = {
	id: string;
	userId: string;
	email: string;
	name: string;
	displayLanguage: string;
	status: ApiMembershipStatus;
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

/** `GET /api/tenants/{tenantId}/organizations` item. */
export type OrganizationRecord = {
	id: string;
	tenantId: string;
	name: string;
	status: ApiMembershipStatus;
};

export type RolePermissionRecord = {
	permissionCode: string;
	operations: ReadonlyArray<string>;
	visibleScope: "tenant" | "organization" | "own";
};

/** `GET /api/tenants/{tenantId}/roles` item. The API keeps no member count. */
export type RoleRecord = {
	id: string;
	tenantId: string;
	name: string;
	kind: "owner" | "custom";
	permissions: ReadonlyArray<RolePermissionRecord>;
	organizationIds: ReadonlyArray<string>;
};

/** `GET /api/tenants/{tenantId}/invitations` item. */
export type InvitationRecord = {
	id: string;
	tenantId: string;
	email: string;
	expiresAt: string;
	cancelledAt: string | null;
	usedAt: string | null;
	roleId: string;
	organizationIds: ReadonlyArray<string>;
	state: "valid" | "expired" | "cancelled" | "used";
};

export const tenantPath = (
	tenantId: string,
	...segments: ReadonlyArray<string>
): string =>
	[
		`/api/tenants/${encodeURIComponent(tenantId)}`,
		...segments.map((segment) => encodeURIComponent(segment)),
	].join("/");

export const useTenantUserRecords = (tenantId: string) =>
	useApiResource<ApiListResponse<TenantUserRecord>>(
		tenantPath(tenantId, "users"),
		"ユーザーを読み込めませんでした。",
	);

export const useOrganizationRecords = (tenantId: string) =>
	useApiResource<ApiListResponse<OrganizationRecord>>(
		tenantPath(tenantId, "organizations"),
		"組織を読み込めませんでした。",
	);

export const useRoleRecords = (tenantId: string) =>
	useApiResource<ApiListResponse<RoleRecord>>(
		tenantPath(tenantId, "roles"),
		"ロールを読み込めませんでした。",
	);

export const useInvitationRecords = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationRecord>>(
		tenantPath(tenantId, "invitations"),
		"招待を読み込めませんでした。",
	);

/** The client a repository function sends its request with; tests pass a fake. */
export type RecordClient = ApiClient;

export const defaultRecordClient: RecordClient = browserApiClient;
