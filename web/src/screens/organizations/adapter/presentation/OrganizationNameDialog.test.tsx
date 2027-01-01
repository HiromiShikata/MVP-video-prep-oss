import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OrganizationListItem } from "../../domain/organizationListItem";
import {
	OrganizationListView,
	type OrganizationListViewProps,
} from "./OrganizationListView";

const organization: OrganizationListItem = {
	id: "o1",
	name: "Example Team",
	status: "active",
	memberCount: 2,
};

const baseProps: OrganizationListViewProps = {
	state: { status: "loaded", data: [organization] },
	canImport: true,
	canEdit: true,
	nameDialog: null,
	nameDraft: "",
	nameErrorMessage: null,
	isSaving: false,
	onRetry: () => {},
	onImport: () => {},
	onRequestCreate: () => {},
	onRequestRename: () => {},
	onChangeName: () => {},
	onCancelName: () => {},
	onSaveName: () => {},
};

describe("OrganizationListView organization name dialog", () => {
	it("offers create in the header and rename on each row with edit permission", () => {
		const markup = renderToStaticMarkup(
			<OrganizationListView {...baseProps} />,
		);
		expect(markup).toContain(">組織を作る<");
		expect(markup).toContain(">名前を変える<");
		expect(markup).not.toContain("組織を作成");
	});

	it("hides create and rename without edit permission and shows them with it", () => {
		const shown = renderToStaticMarkup(<OrganizationListView {...baseProps} />);
		expect(shown).toContain(">組織を作る<");
		const hidden = renderToStaticMarkup(
			<OrganizationListView {...baseProps} canEdit={false} />,
		);
		expect(hidden).toContain("Example Team");
		expect(hidden).not.toContain(">組織を作る<");
		expect(hidden).not.toContain(">名前を変える<");
	});

	it.each<{
		name: string;
		props: Partial<OrganizationListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "the create dialog is titled 組織を作成 and has the name field and the create action",
			props: {
				nameDialog: { mode: "create" },
				nameDraft: "",
			},
			contains: [
				"組織を作成",
				"組織の名前",
				'for="organization-name"',
				">作成する<",
				">戻る<",
			],
			absent: ["組織の名前を変更"],
		},
		{
			name: "the rename dialog is titled 組織の名前を変更, holds the current name and has the change action",
			props: {
				nameDialog: { mode: "rename", organization },
				nameDraft: "Example Team",
			},
			contains: [
				"組織の名前を変更",
				'value="Example Team"',
				">変更する<",
				">戻る<",
			],
			absent: ["組織を作成"],
		},
		{
			name: "an empty name shows its message as an alert in the dialog",
			props: {
				nameDialog: { mode: "create" },
				nameErrorMessage: "組織の名前を入力してください。",
			},
			contains: ['role="alert"', "組織の名前を入力してください。"],
			absent: [],
		},
		{
			name: "a save in progress disables the action",
			props: {
				nameDialog: { mode: "rename", organization },
				nameDraft: "Example Team",
				isSaving: true,
			},
			contains: ["保存中", "disabled"],
			absent: [],
		},
		{
			name: "no dialog is open until create or rename is requested",
			props: {},
			contains: ["Example Team", ">組織を作る<"],
			absent: ["組織を作成", "組織の名前を変更"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<OrganizationListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
