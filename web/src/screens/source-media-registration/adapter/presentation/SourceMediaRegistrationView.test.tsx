import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	SourceMediaRegistrationView,
	type SourceMediaRegistrationViewProps,
} from "./SourceMediaRegistrationView";

const baseProps: SourceMediaRegistrationViewProps = {
	breadcrumbs: [{ label: "素材" }],
	form: { name: "Example", file: null, rightsConfirmed: false },
	errors: { name: null, file: null, rightsConfirmed: null },
	durationSeconds: null,
	isSending: false,
	progress: null,
	failureMessage: null,
	onChangeName: () => {},
	onSelectFile: () => {},
	onChangeRightsConfirmed: () => {},
	onSubmit: () => {},
	onCancel: () => {},
};

const render = (props: Partial<SourceMediaRegistrationViewProps>) =>
	renderToStaticMarkup(
		<SourceMediaRegistrationView {...baseProps} {...props} />,
	);

describe("SourceMediaRegistrationView", () => {
	it("disables the register action until the rights consent is checked", () => {
		const unchecked = render({});
		expect(unchecked).toContain("disabled");
		expect(unchecked).toContain('type="checkbox"');
		const checked = render({
			form: { name: "Example", file: null, rightsConfirmed: true },
		});
		expect(checked).not.toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*登録/);
	});

	it("shows the consent message when the consent is missing", () => {
		const markup = render({
			errors: {
				name: null,
				file: null,
				rightsConfirmed:
					"素材の利用の許諾（出演者と権利者）を確認してください。",
			},
		});
		expect(markup).toContain(
			"素材の利用の許諾（出演者と権利者）を確認してください。",
		);
	});

	it("limits the file picker to MP4 and MOV", () => {
		expect(render({})).toContain(
			'accept=".mp4,.mov,video/mp4,video/quicktime"',
		);
	});

	it("shows the length read from the file", () => {
		expect(render({ durationSeconds: 3725 })).toContain("尺 01:02:05");
	});

	it("shows progress by part and offers cancel while sending", () => {
		const markup = render({
			isSending: true,
			progress: { completedParts: 3, totalParts: 8 },
		});
		expect(markup).toContain('role="progressbar"');
		expect(markup).toContain('aria-valuenow="37"');
		expect(markup).toContain("送信中 3 / 8 パート");
		expect(markup).toContain("送信を取りやめる");
	});

	it("shows a failed part as an alert", () => {
		const markup = render({
			failureMessage: "2 番目のパートの送信に失敗しました。",
		});
		expect(markup).toContain('role="alert"');
		expect(markup).toContain("2 番目のパートの送信に失敗しました。");
	});

	it("starts the content at the layout's own padding, with no second padding", () => {
		const markup = renderToStaticMarkup(
			<SourceMediaRegistrationView {...baseProps} />,
		);
		expect(markup.startsWith('<div class="flex flex-col gap-6">')).toBe(true);
	});
});
