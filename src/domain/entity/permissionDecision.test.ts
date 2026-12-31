import { permissionCodes, permissionDefinitions } from "./permission";
import type { PermissionCode, PermissionOperation } from "./permission";
import { describe, expect, it } from "vitest";
import {
	decidePermission,
	type PermissionActor,
	type PermissionDecision,
	type PermissionGrant,
	type PermissionRequest,
} from "./permissionDecision";

const ownerGrant: PermissionGrant = {
	roleKind: "owner",
	permissionCode: "style_guide",
	operations: [],
	visibleScope: "tenant",
	roleOrganizationIds: [],
};
const styleGuideEditOwnGrant: PermissionGrant = {
	roleKind: "custom",
	permissionCode: "style_guide",
	operations: ["view", "edit"],
	visibleScope: "own",
	roleOrganizationIds: [],
};
const mediaRegisterOrganizationGrant: PermissionGrant = {
	roleKind: "custom",
	permissionCode: "media",
	operations: ["view", "register"],
	visibleScope: "organization",
	roleOrganizationIds: ["organization-1"],
};
const styleGuideViewTenantGrant: PermissionGrant = {
	roleKind: "custom",
	permissionCode: "style_guide",
	operations: ["view"],
	visibleScope: "tenant",
	roleOrganizationIds: [],
};

const actorWith = (
	grants: readonly PermissionGrant[],
	overrides: Partial<PermissionActor> = {},
): PermissionActor => ({
	isSuperAdmin: false,
	tenantId: "tenant-1",
	tenantUserId: "tenant-user-1",
	tenantUserStatus: "active",
	grants,
	...overrides,
});

const requestFor = (
	overrides: {
		permissionCode?: PermissionCode;
		operation?: PermissionOperation;
		target?: Partial<PermissionRequest["target"]>;
	} = {},
): PermissionRequest => ({
	permissionCode: overrides.permissionCode ?? "style_guide",
	operation: overrides.operation ?? "view",
	target: {
		tenantId: "tenant-1",
		organizationIds: [],
		createdByTenantUserId: "tenant-user-2",
		...overrides.target,
	},
});

const cases: readonly {
	name: string;
	actor: PermissionActor;
	request: PermissionRequest;
	expected: PermissionDecision;
}[] = [
	{
		name: "owner role reaches any operation of any scope in its tenant",
		actor: actorWith([ownerGrant]),
		request: requestFor({ operation: "delete" }),
		expected: { allowed: true },
	},
	{
		name: "tenant scope grant allows a target created by someone else",
		actor: actorWith([styleGuideViewTenantGrant]),
		request: requestFor(),
		expected: { allowed: true },
	},
	{
		name: "operation not in the grant is not granted",
		actor: actorWith([styleGuideEditOwnGrant]),
		request: requestFor({
			operation: "delete",
			target: { createdByTenantUserId: "tenant-user-1" },
		}),
		expected: { allowed: false, reason: "not_granted" },
	},
	{
		name: "own scope allows a target the actor created",
		actor: actorWith([styleGuideEditOwnGrant]),
		request: requestFor({
			operation: "edit",
			target: { createdByTenantUserId: "tenant-user-1" },
		}),
		expected: { allowed: true },
	},
	{
		name: "own scope denies a target created by someone else",
		actor: actorWith([styleGuideEditOwnGrant]),
		request: requestFor({
			operation: "edit",
			target: { createdByTenantUserId: "tenant-user-2" },
		}),
		expected: { allowed: false, reason: "out_of_visible_scope" },
	},
	{
		name: "organization scope allows a target in a role organization",
		actor: actorWith([mediaRegisterOrganizationGrant]),
		request: requestFor({
			permissionCode: "media",
			operation: "register",
			target: { organizationIds: ["organization-1"] },
		}),
		expected: { allowed: true },
	},
	{
		name: "organization scope denies a target in another organization",
		actor: actorWith([mediaRegisterOrganizationGrant]),
		request: requestFor({
			permissionCode: "media",
			operation: "register",
			target: { organizationIds: ["organization-2"] },
		}),
		expected: { allowed: false, reason: "out_of_visible_scope" },
	},
	{
		name: "organization scope denies a target with no organization",
		actor: actorWith([mediaRegisterOrganizationGrant]),
		request: requestFor({
			permissionCode: "media",
			operation: "register",
			target: { organizationIds: [] },
		}),
		expected: { allowed: false, reason: "out_of_visible_scope" },
	},
	{
		name: "a wider grant in another role makes the request allowed",
		actor: actorWith([styleGuideEditOwnGrant, styleGuideViewTenantGrant]),
		request: requestFor(),
		expected: { allowed: true },
	},
	{
		name: "a target in another tenant is denied even for the owner role",
		actor: actorWith([ownerGrant]),
		request: requestFor({ target: { tenantId: "tenant-2" } }),
		expected: { allowed: false, reason: "other_tenant" },
	},
	{
		name: "a suspended tenant user is denied even for the owner role",
		actor: actorWith([ownerGrant], { tenantUserStatus: "suspended" }),
		request: requestFor(),
		expected: { allowed: false, reason: "suspended_user" },
	},
	{
		name: "an actor without any grant is not granted tenant data",
		actor: actorWith([]),
		request: requestFor(),
		expected: { allowed: false, reason: "not_granted" },
	},
	{
		name: "a super admin reaches a target in another tenant without any grant",
		actor: actorWith([], { isSuperAdmin: true }),
		request: requestFor({ target: { tenantId: "tenant-2" } }),
		expected: { allowed: true },
	},
	{
		name: "a super admin reaches a target outside its own visible scope",
		actor: actorWith([], { isSuperAdmin: true }),
		request: requestFor({
			permissionCode: "media",
			operation: "delete",
			target: {
				createdByTenantUserId: "tenant-user-2",
				organizationIds: ["organization-9"],
			},
		}),
		expected: { allowed: true },
	},
	{
		name: "a suspended super admin is refused",
		actor: actorWith([], { isSuperAdmin: true, tenantUserStatus: "suspended" }),
		request: requestFor({ target: { tenantId: "tenant-2" } }),
		expected: { allowed: false, reason: "suspended_user" },
	},
	{
		name: "a suspended user is refused for another tenant too",
		actor: actorWith([ownerGrant], { tenantUserStatus: "suspended" }),
		request: requestFor({ target: { tenantId: "tenant-2" } }),
		expected: { allowed: false, reason: "suspended_user" },
	},
];

describe("decidePermission", () => {
	it("returns the expected decision for each permission case", () => {
		const results = cases.map((testCase) => ({
			name: testCase.name,
			decision: decidePermission(testCase.actor, testCase.request),
		}));
		const expected = cases.map((testCase) => ({
			name: testCase.name,
			decision: testCase.expected,
		}));
		expect(results).toEqual(expected);
	});

	it("lets a super admin perform every operation of every permission code", () => {
		const actor = actorWith([], { isSuperAdmin: true });
		const requests = permissionCodes.flatMap((permissionCode) =>
			permissionDefinitions[permissionCode].operations.map((operation) => ({
				name: `${permissionCode}:${operation}`,
				decision: decidePermission(
					actor,
					requestFor({
						permissionCode,
						operation,
						target: { tenantId: "tenant-2" },
					}),
				),
			})),
		);
		expect(requests).toEqual(
			permissionCodes.flatMap((permissionCode) =>
				permissionDefinitions[permissionCode].operations.map((operation) => ({
					name: `${permissionCode}:${operation}`,
					decision: { allowed: true },
				})),
			),
		);
	});
});
