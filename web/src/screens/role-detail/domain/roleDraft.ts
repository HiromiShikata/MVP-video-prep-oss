import {
	permissionCodes,
	permissionDefinitions,
	type PermissionCode,
	type PermissionOperation,
	type VisibleScope,
} from "../../../../../src/domain/entity/permission";
import { createRolePermission } from "../../../../../src/domain/entity/rolePermission";
import type { RolePermissionRecord } from "../../../api/tenantRecords";
import { toggleSelectedId } from "../../../format/selection";

/** One permission row of the role form: the operations held and the range seen. */
export type RolePermissionDraft = {
	permissionCode: PermissionCode;
	operations: ReadonlyArray<PermissionOperation>;
	visibleScope: VisibleScope | null;
};

/** A permission the role holds, as the role detail answers it. */
export type GrantedRolePermission = {
	permissionCode: PermissionCode;
	operations: ReadonlyArray<PermissionOperation>;
	visibleScope: VisibleScope;
};

export const permissionLabelOf: Readonly<Record<PermissionCode, string>> = {
	style_guide: "制作基準",
	media: "参考動画と素材",
	clip_subtitle: "切り抜きと字幕",
	export: "書き出し",
	user_invitation: "ユーザーと組織",
	role_permission: "ロールと権限",
	tenant_setting: "テナント設定",
};

export const operationLabelOf: Readonly<Record<PermissionOperation, string>> = {
	view: "閲覧",
	create: "作成",
	edit: "編集",
	delete: "削除",
	register: "登録",
	check: "照合",
	execute: "実行",
	import: "取り込み",
	invite: "招待",
	suspend: "停止",
};

export const visibleScopeLabelOf: Readonly<Record<VisibleScope, string>> = {
	tenant: "全体",
	organization: "指定組織",
	own: "自分",
};

export const SCOPE_NOT_CHOSEN_LABEL = "選ぶ";

/** Builds one draft row per permission, filled from what the role already holds. */
export const roleDraftsOf = (
	granted: ReadonlyArray<GrantedRolePermission>,
): ReadonlyArray<RolePermissionDraft> =>
	permissionCodes.map((permissionCode) => {
		const held = granted.find((item) => item.permissionCode === permissionCode);
		return held === undefined
			? { permissionCode, operations: [], visibleScope: null }
			: {
					permissionCode,
					operations: held.operations,
					visibleScope: held.visibleScope,
				};
	});

/** A permission that has a single range (for example the tenant) takes it without a choice. */
const onlyScopeOf = (permissionCode: PermissionCode): VisibleScope | null => {
	const scopes = permissionDefinitions[permissionCode].visibleScopes;
	return scopes.length === 1 ? (scopes[0] ?? null) : null;
};

export const toggleRoleOperation = (
	drafts: ReadonlyArray<RolePermissionDraft>,
	permissionCode: PermissionCode,
	operation: PermissionOperation,
): ReadonlyArray<RolePermissionDraft> =>
	drafts.map((draft) => {
		if (draft.permissionCode !== permissionCode) {
			return draft;
		}
		const held = draft.operations.includes(operation);
		const operations = held
			? draft.operations.filter((item) => item !== operation)
			: [...draft.operations, operation];
		return {
			...draft,
			operations,
			visibleScope:
				operations.length === 0
					? null
					: (draft.visibleScope ?? onlyScopeOf(permissionCode)),
		};
	});

export const changeRoleScope = (
	drafts: ReadonlyArray<RolePermissionDraft>,
	permissionCode: PermissionCode,
	visibleScope: VisibleScope | null,
): ReadonlyArray<RolePermissionDraft> =>
	drafts.map((draft) =>
		draft.permissionCode === permissionCode
			? { ...draft, visibleScope }
			: draft,
	);

export const ROLE_NAME_EMPTY_MESSAGE = "ロールの名前を入力してください。";
export const SCOPE_REQUIRED_MESSAGE = "見られる範囲を選んでください。";

export type RoleDraftErrors = {
	name: string | null;
	permissions: Partial<Record<PermissionCode, string>>;
};

const domainReasonMessage = (reason: string): string =>
	reason === "operation_not_in_permission"
		? "選べない操作があります。"
		: reason === "scope_not_in_permission"
			? "選べない見られる範囲があります。"
			: reason === "duplicate_operation"
				? "同じ操作が重なっています。"
				: "権限を確かめてください。";

/**
 * Checks the name and every permission row the role will hold. A row without
 * operations grants nothing and is not checked.
 */
export const validateRoleDraft = (
	name: string,
	drafts: ReadonlyArray<RolePermissionDraft>,
): RoleDraftErrors => {
	const permissions: Partial<Record<PermissionCode, string>> = {};
	for (const draft of drafts) {
		if (draft.operations.length === 0) {
			continue;
		}
		if (draft.visibleScope === null) {
			permissions[draft.permissionCode] = SCOPE_REQUIRED_MESSAGE;
			continue;
		}
		const checked = createRolePermission({
			id: "",
			roleId: "",
			permissionCode: draft.permissionCode,
			operations: draft.operations,
			visibleScope: draft.visibleScope,
		});
		if (!checked.ok) {
			const reason = checked.error.reason;
			permissions[draft.permissionCode] = domainReasonMessage(reason);
		}
	}
	return {
		name: name.trim() === "" ? ROLE_NAME_EMPTY_MESSAGE : null,
		permissions,
	};
};

export const hasRoleDraftErrors = (errors: RoleDraftErrors): boolean =>
	errors.name !== null || Object.keys(errors.permissions).length > 0;

/** The permissions the role keeps: only rows that grant at least one operation. */
export const grantedPermissionsOf = (
	drafts: ReadonlyArray<RolePermissionDraft>,
): ReadonlyArray<GrantedRolePermission> =>
	drafts.flatMap((draft) =>
		draft.operations.length === 0 || draft.visibleScope === null
			? []
			: [
					{
						permissionCode: draft.permissionCode,
						operations: draft.operations,
						visibleScope: draft.visibleScope,
					},
				],
	);

/** The permissions a role record holds, keeping only the codes this screen knows. */
export const grantedPermissionsOfRecords = (
	records: ReadonlyArray<RolePermissionRecord>,
): ReadonlyArray<GrantedRolePermission> =>
	records.flatMap((record) =>
		(permissionCodes as ReadonlyArray<string>).includes(record.permissionCode)
			? [
					{
						permissionCode: record.permissionCode as PermissionCode,
						operations: record.operations as ReadonlyArray<PermissionOperation>,
						visibleScope: record.visibleScope,
					},
				]
			: [],
	);

/** The organization list is needed only when a row that grants something has the organization range. */
export const needsOrganizationChoice = (
	drafts: ReadonlyArray<RolePermissionDraft>,
): boolean =>
	drafts.some(
		(draft) =>
			draft.operations.length > 0 && draft.visibleScope === "organization",
	);

export const toggleRoleOrganization = (
	organizationIds: ReadonlyArray<string>,
	organizationId: string,
): ReadonlyArray<string> => toggleSelectedId(organizationIds, organizationId);
