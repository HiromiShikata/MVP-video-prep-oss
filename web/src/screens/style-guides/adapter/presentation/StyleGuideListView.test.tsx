import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	StyleGuideListView,
	type StyleGuideCreateState,
	type StyleGuideListViewProps,
} from "./StyleGuideListView";

const closedCreate: StyleGuideCreateState = {
	isOpen: false,
	name: "",
	nameError: null,
	isSaving: false,
	failureMessage: null,
};

const baseProps: StyleGuideListViewProps = {
	canCreate: true,
	state: {
		status: "loaded",
		data: [
			{
				id: "g1",
				tenantId: "t1",
				name: "Example style guide",
				updatedAt: "2026-12-31T01:15:00Z",
			},
		],
	},
	onRetry: () => {},
	create: closedCreate,
	onOpenCreate: () => {},
	onCloseCreate: () => {},
	onChangeCreateName: () => {},
	onSubmitCreate: () => {},
	onOpenStyleGuide: () => {},
};

const render = (props: Partial<StyleGuideListViewProps>) =>
	renderToStaticMarkup(<StyleGuideListView {...baseProps} {...props} />);

describe("StyleGuideListView", () => {
	it("lists each style guide with its updated day in UTC", () => {
		const markup = render({});
		expect(markup).toContain("Example style guide");
		expect(markup).toContain("2026-12-31");
		expect(markup).toContain("制作基準の一覧");
	});

	it("shows the empty state with a create action when there are no guides", () => {
		const markup = render({ state: { status: "loaded", data: [] } });
		expect(markup).toContain("制作基準はまだありません");
		expect(markup).not.toContain("制作基準の一覧");
	});

	it("shows the loading state while the list is read", () => {
		expect(render({ state: { status: "loading" } })).toContain(
			"読み込み中です",
		);
	});

	it("shows the failure message with a retry action", () => {
		const markup = render({
			state: { status: "failed", message: "読み込めませんでした。" },
		});
		expect(markup).toContain("読み込めませんでした。");
		expect(markup).toContain("再読み込み");
	});

	it("shows the create dialog with the name field only when it is open", () => {
		expect(render({})).not.toContain('id="style-guide-name"');
		const markup = render({
			create: { ...closedCreate, isOpen: true, name: "Example" },
		});
		expect(markup).toContain('id="style-guide-name"');
		expect(markup).toContain('value="Example"');
	});

	it("shows the name error and the create failure inside the dialog", () => {
		const markup = render({
			create: {
				...closedCreate,
				isOpen: true,
				nameError: "名前を入力してください。",
				failureMessage: "作成できませんでした。",
			},
		});
		expect(markup).toContain("名前を入力してください。");
		expect(markup).toContain("作成できませんでした。");
	});
	it('hides "制作基準を作成" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(
			<StyleGuideListView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<StyleGuideListView {...baseProps} canCreate={false} />,
		);
		expect(withPermission).toContain("制作基準を作成");
		expect(withoutPermission).not.toContain("制作基準を作成");
	});

	it("starts the content at the layout's own padding, with no second padding", () => {
		const markup = renderToStaticMarkup(<StyleGuideListView {...baseProps} />);
		expect(markup.startsWith('<div class="flex flex-col gap-6">')).toBe(true);
	});
});
