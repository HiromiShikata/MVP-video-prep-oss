import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	StyleGuideEditView,
	type StyleGuideEditViewProps,
} from "./StyleGuideEditView";

const baseProps: StyleGuideEditViewProps = {
	title: "Example style guide",
	breadcrumbs: [{ label: "制作基準" }],
	form: {
		duration: "00:01:15",
		subtitlePosition: "bottom",
		charsPerLine: "16",
		status: "confirmed",
	},
	loadState: { status: "loaded", data: [] },
	errors: { duration: null, subtitlePosition: null, charsPerLine: null },
	isSaving: false,
	saveFailureMessage: null,
	onRetry: () => {},
	onChange: () => {},
	onSave: () => {},
};

const render = (props: Partial<StyleGuideEditViewProps>) =>
	renderToStaticMarkup(<StyleGuideEditView {...baseProps} {...props} />);

describe("StyleGuideEditView", () => {
	it("labels the duration as an upper limit and explains what it means", () => {
		const markup = render({});
		expect(markup).toContain("尺の上限");
		expect(markup).toContain("以下なら「合う」、超えたら「直す」");
	});

	it("shows the saved values in the fields", () => {
		const markup = render({});
		expect(markup).toContain('value="00:01:15"');
		expect(markup).toContain('value="16"');
		expect(markup).toContain('<option value="bottom" selected="">下</option>');
		expect(markup).toContain(
			'<option value="confirmed" selected="">確定</option>',
		);
	});

	it("shows each validation message next to its field", () => {
		const markup = render({
			errors: {
				duration: "尺を入力してください。",
				subtitlePosition: "テロップの位置を選んでください。",
				charsPerLine: "字幕の文字数を入力してください。",
			},
		});
		expect(markup).toContain("尺を入力してください。");
		expect(markup).toContain("テロップの位置を選んでください。");
		expect(markup).toContain("字幕の文字数を入力してください。");
		expect(markup).toContain('aria-invalid="true"');
	});

	it("disables the save action while the form is loading", () => {
		const markup = render({ form: null, loadState: { status: "loading" } });
		expect(markup).toContain("読み込み中です");
		expect(markup).not.toContain('id="style-rule-duration"');
	});

	it("shows the save failure as an alert", () => {
		const markup = render({ saveFailureMessage: "保存できませんでした。" });
		expect(markup).toContain('role="alert"');
		expect(markup).toContain("保存できませんでした。");
	});

	it("starts the content at the layout's own padding, with no second padding", () => {
		const markup = renderToStaticMarkup(<StyleGuideEditView {...baseProps} />);
		expect(markup.startsWith('<div class="flex flex-col gap-6">')).toBe(true);
	});
});
