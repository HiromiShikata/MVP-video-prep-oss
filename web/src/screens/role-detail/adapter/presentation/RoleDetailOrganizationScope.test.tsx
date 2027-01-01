import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { roleDraftsOf } from "../../domain/roleDraft";
import {
	RoleDetailView,
	type RoleDetailViewProps,
	type RoleEditorView,
} from "./RoleDetailView";

const noop = () => {};

const organizations = [
	{ id: "o1", name: "Example Team" },
	{ id: "o2", name: "Other Team" },
];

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
	onSave: noop,
	onRequestDelete: noop,
	onCancelDelete: noop,
	onConfirmDelete: noop,
	organizations,
	selectedOrganizationIds: ["o2"],
	organizationErrorMessage: null,
	onToggleOrganization: noop,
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

const pickerLabel = 'aria-label="見られる組織"';

/** Whether the checkbox that opens the label `label` is checked; a missing label fails. */
const isCheckedByLabel = (markup: string, label: string): boolean => {
	const labelAt = markup.indexOf(`>${label}</label>`);
	expect(labelAt).toBeGreaterThan(-1);
	const inputAt = markup.lastIndexOf("<input", labelAt);
	const inputTag = markup.slice(inputAt, markup.indexOf(">", inputAt) + 1);
	return inputTag.includes('checked=""');
};

describe("RoleDetailView organization choice", () => {
	it.each<{
		name: string;
		props: RoleDetailViewProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "a 指定組織 range shows the tenant organizations as checkboxes",
			props: baseProps,
			contains: [pickerLabel, "Example Team", "Other Team", 'type="checkbox"'],
			absent: [],
		},
		{
			name: "a failed save with the empty organization answer shows the message at the list",
			props: withEditor({
				organizationErrorMessage: "見られる組織を一つ以上選んでください。",
			}),
			contains: [pickerLabel, "見られる組織を一つ以上選んでください。"],
			absent: [],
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

	it("checks the saved organization and leaves the other one unchecked", () => {
		const markup = renderToStaticMarkup(<RoleDetailView {...baseProps} />);
		expect(isCheckedByLabel(markup, "Other Team")).toBe(true);
		expect(isCheckedByLabel(markup, "Example Team")).toBe(false);
	});

	it("checks no organization when the role sees none yet", () => {
		const markup = renderToStaticMarkup(
			<RoleDetailView {...withEditor({ selectedOrganizationIds: [] })} />,
		);
		expect(isCheckedByLabel(markup, "Example Team")).toBe(false);
		expect(isCheckedByLabel(markup, "Other Team")).toBe(false);
	});

	it("hides the organization choice without edit permission and shows it with it", () => {
		const shown = renderToStaticMarkup(<RoleDetailView {...baseProps} />);
		expect(shown).toContain(pickerLabel);
		const hidden = renderToStaticMarkup(
			<RoleDetailView {...withEditor({ canEdit: false })} />,
		);
		expect(hidden).not.toContain(pickerLabel);
		expect(hidden).not.toContain('type="checkbox"');
	});

	it("hides the organization choice when no permission has the 指定組織 range", () => {
		const shown = renderToStaticMarkup(<RoleDetailView {...baseProps} />);
		expect(shown).toContain(pickerLabel);
		const hidden = renderToStaticMarkup(
			<RoleDetailView
				{...withEditor({
					drafts: roleDraftsOf([
						{
							permissionCode: "style_guide",
							operations: ["view"],
							visibleScope: "tenant",
						},
					]),
				})}
			/>,
		);
		expect(hidden).not.toContain(pickerLabel);
	});
});
