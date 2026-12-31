import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { roleDraftsOf } from "../../domain/roleDraft";
import {
	RoleDetailView,
	type RoleDetailViewProps,
	type RoleEditorView,
} from "./RoleDetailView";

const noop = () => {};

const editable: RoleEditorView = {
	listHref: "/tenants/t1/roles",
	roleName: "Editor",
	memberCount: 3,
	isFixed: false,
	canEdit: true,
	canDelete: true,
	name: "Editor",
	nameError: null,
	drafts: roleDraftsOf([
		{
			permissionCode: "style_guide",
			operations: ["view"],
			visibleScope: "organization",
		},
	]),
	permissionErrors: {},
	isSaving: false,
	saveErrorMessage: null,
	isConfirmingDelete: false,
	isDeleting: false,
	deleteErrorMessage: null,
	onChangeName: noop,
	onToggleOperation: noop,
	onChangeScope: noop,
	onToggleOrganization: noop,
	organizationPicker: null,
	onSave: noop,
	onRequestDelete: noop,
	onCancelDelete: noop,
	onConfirmDelete: noop,
};

const baseProps: RoleDetailViewProps = {
	listHref: "/tenants/t1/roles",
	state: { status: "loaded", data: editable },
	onRetry: noop,
};

const withEditor = (
	overrides: Partial<RoleEditorView>,
): RoleDetailViewProps => ({
	...baseProps,
	state: { status: "loaded", data: { ...editable, ...overrides } },
});

describe("RoleDetailView", () => {
	it.each<{
		name: string;
		props: RoleDetailViewProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "custom role: shows the name, member count, all seven permission rows and the save and delete actions",
			props: baseProps,
			contains: [
				"人数",
				"3 人",
				"制作基準",
				"参考動画と素材",
				"切り抜きと字幕",
				"書き出し",
				"ユーザーと組織",
				"ロールと権限",
				"テナント設定",
				"閲覧",
				"指定組織",
				"テナント全体",
				">保存<",
				">削除<",
				'for="role-detail-name"',
			],
			absent: ["固定のロールは"],
		},
		{
			name: "a permission with one range shows the range as text, not a choice",
			props: baseProps,
			contains: ["テナント全体"],
			absent: ['aria-label="ロールと権限の見られる範囲"'],
		},
		{
			name: "a permission with several ranges offers the choice with the placeholder",
			props: baseProps,
			contains: [
				'aria-label="制作基準の見られる範囲"',
				">選ぶ<",
				">全体<",
				">自分<",
			],
			absent: [],
		},
		{
			name: "a fixed role is read-only with no save or delete action",
			props: withEditor({
				roleName: "Owner",
				isFixed: true,
				canEdit: false,
				canDelete: false,
			}),
			contains: ["固定のロールは、変更も削除もできません。", "disabled"],
			absent: [">保存<", "bg-danger"],
		},
		{
			name: "without edit permission the name is read-only and no save action is shown",
			props: withEditor({ canEdit: false }),
			contains: ["readOnly", "bg-danger"],
			absent: [">保存<"],
		},
		{
			name: "a name error and a row error are linked and shown",
			props: withEditor({
				nameError: "ロールの名前を入力してください。",
				permissionErrors: { style_guide: "見られる範囲を選んでください。" },
			}),
			contains: [
				'aria-describedby="role-detail-name-error"',
				"ロールの名前を入力してください。",
				"制作基準: 見られる範囲を選んでください。",
			],
			absent: [],
		},
		{
			name: "saving disables the save action",
			props: withEditor({ isSaving: true }),
			contains: ["保存中", "disabled"],
			absent: [],
		},
		{
			name: "a failed save shows its message as an alert",
			props: withEditor({ saveErrorMessage: "保存できませんでした。" }),
			contains: ['role="alert"', "保存できませんでした。"],
			absent: [],
		},
		{
			name: "the delete confirmation says the role cannot be restored and offers back and delete",
			props: withEditor({ isConfirmingDelete: true }),
			contains: [
				"ロールを削除しますか",
				"Editor を削除すると、元に戻せません。",
				">戻る<",
				">削除する<",
			],
			absent: [],
		},
		{
			name: "a failed delete shows its message in the confirmation",
			props: withEditor({
				isConfirmingDelete: true,
				deleteErrorMessage: "削除できませんでした。",
			}),
			contains: ['role="alert"', "削除できませんでした。"],
			absent: [],
		},
		{
			name: "loading: shows the loading status",
			props: { ...baseProps, state: { status: "loading" } },
			contains: ['role="status"'],
			absent: ["制作基準"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: {
				...baseProps,
				state: { status: "failed", message: "読み込めません" },
			},
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["制作基準"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(<RoleDetailView {...props} />);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});

describe("RoleDetailView organization range and delete", () => {
	const editor: RoleEditorView = {
		listHref: "/tenants/t1/roles",
		roleName: "Editor",
		memberCount: null,
		isFixed: false,
		canEdit: true,
		canDelete: true,
		name: "Editor",
		nameError: null,
		drafts: roleDraftsOf([
			{
				permissionCode: "style_guide",
				operations: ["view"],
				visibleScope: "organization",
			},
		]),
		organizationPicker: {
			organizations: [{ id: "o1", name: "Example Team A" }],
			selectedIds: ["o1"],
		},
		onToggleOrganization: noop,
		permissionErrors: {},
		isSaving: false,
		saveErrorMessage: null,
		isConfirmingDelete: false,
		isDeleting: false,
		deleteErrorMessage: null,
		onChangeName: noop,
		onToggleOperation: noop,
		onChangeScope: noop,
		onSave: noop,
		onRequestDelete: noop,
		onCancelDelete: noop,
		onConfirmDelete: noop,
	};

	it("shows the organization checkboxes when a row has the organization range", () => {
		const markup = renderToStaticMarkup(
			<RoleDetailView
				listHref="/tenants/t1/roles"
				state={{ status: "loaded", data: editor }}
				onRetry={noop}
			/>,
		);
		expect(markup).toContain("見られる組織");
		expect(markup).toContain("Example Team A");
		expect(markup).toContain('checked=""');
	});

	it("hides the organization checkboxes when no row has the organization range", () => {
		const markup = renderToStaticMarkup(
			<RoleDetailView
				listHref="/tenants/t1/roles"
				state={{
					status: "loaded",
					data: { ...editor, organizationPicker: null },
				}}
				onRetry={noop}
			/>,
		);
		expect(markup).not.toContain("見られる組織");
	});

	it("the member count is shown as a dash when the members cannot be read", () => {
		const markup = renderToStaticMarkup(
			<RoleDetailView
				listHref="/tenants/t1/roles"
				state={{ status: "loaded", data: editor }}
				onRetry={noop}
			/>,
		);
		expect(markup).toContain("—");
		expect(markup).toContain("bg-danger");
	});
});
