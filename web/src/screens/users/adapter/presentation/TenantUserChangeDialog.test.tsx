import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";
import {
	TenantUserListView,
	type TenantUserListViewProps,
} from "./TenantUserListView";

const active: TenantUserListItem = {
	id: "tu1",
	email: "member@example.com",
	name: "Example Member",
	status: "active",
	organizationNames: ["Example Team"],
	roleNames: ["Editor"],
};

const changeDialog: NonNullable<TenantUserListViewProps["changeDialog"]> = {
	userName: "Example Member",
	userEmail: "member@example.com",
	organizationOptions: [
		{ id: "o1", name: "Example Team" },
		{ id: "o2", name: "Other Team" },
	],
	roleOptions: [
		{ id: "r1", name: "Editor" },
		{ id: "r2", name: "Viewer" },
	],
	selectedOrganizationIds: ["o1"],
	selectedRoleIds: ["r2"],
	errorMessage: null,
	isSaving: false,
};

const baseProps: TenantUserListViewProps = {
	state: { status: "loaded", data: [active] },
	canImport: true,
	canInvite: true,
	canSuspend: true,
	currentUserEmail: "someone-else@example.com",
	canChange: true,
	suspendTarget: null,
	isSuspending: false,
	actionErrorMessage: null,
	changeDialog: null,
	onRetry: () => {},
	onImport: () => {},
	onInvite: () => {},
	onRequestSuspend: () => {},
	onCancelSuspend: () => {},
	onConfirmSuspend: () => {},
	onRequestChange: () => {},
	onCancelChange: () => {},
	onToggleChangeOrganization: () => {},
	onToggleChangeRole: () => {},
	onSaveChange: () => {},
};

/** Whether the checkbox that opens the label `label` is checked; a missing label fails. */
const isCheckedByLabel = (markup: string, label: string): boolean => {
	const labelAt = markup.indexOf(`>${label}</label>`);
	expect(labelAt).toBeGreaterThan(-1);
	const inputAt = markup.lastIndexOf("<input", labelAt);
	const inputTag = markup.slice(inputAt, markup.indexOf(">", inputAt) + 1);
	return inputTag.includes('checked=""');
};

describe("TenantUserListView change dialog", () => {
	it("offers the change action on each row with the change permission", () => {
		const markup = renderToStaticMarkup(<TenantUserListView {...baseProps} />);
		expect(markup).toContain(">変更<");
	});

	it("hides the change action without the permission and shows it with it", () => {
		const shown = renderToStaticMarkup(<TenantUserListView {...baseProps} />);
		expect(shown).toContain(">変更<");
		const hidden = renderToStaticMarkup(
			<TenantUserListView {...baseProps} canChange={false} />,
		);
		expect(hidden).toContain("Example Member");
		expect(hidden).not.toContain(">変更<");
	});

	it.each<{
		name: string;
		props: Partial<TenantUserListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "the dialog names the user and lists the organizations and roles to choose",
			props: { changeDialog },
			contains: [
				"ユーザーの組織とロールを変更",
				"Example Member（member@example.com）",
				"Example Team",
				"Other Team",
				"Editor",
				"Viewer",
				">保存<",
				">戻る<",
			],
			absent: ["ユーザーを停止しますか"],
		},
		{
			name: "a failed change shows its message as an alert in the dialog",
			props: {
				changeDialog: {
					...changeDialog,
					errorMessage:
						"変更できませんでした。時間をおいて再度お試しください。",
				},
			},
			contains: [
				'role="alert"',
				"変更できませんでした。時間をおいて再度お試しください。",
			],
			absent: [],
		},
		{
			name: "a save in progress disables the save action",
			props: { changeDialog: { ...changeDialog, isSaving: true } },
			contains: ["保存中", "disabled"],
			absent: [],
		},
		{
			name: "no dialog is open until a change is requested",
			props: {},
			contains: ["Example Member", ">変更<"],
			absent: ["ユーザーの組織とロールを変更"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<TenantUserListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("checks the organizations and roles the user already has", () => {
		const markup = renderToStaticMarkup(
			<TenantUserListView {...baseProps} changeDialog={changeDialog} />,
		);
		expect(isCheckedByLabel(markup, "Example Team")).toBe(true);
		expect(isCheckedByLabel(markup, "Other Team")).toBe(false);
		expect(isCheckedByLabel(markup, "Editor")).toBe(false);
		expect(isCheckedByLabel(markup, "Viewer")).toBe(true);
	});
});
