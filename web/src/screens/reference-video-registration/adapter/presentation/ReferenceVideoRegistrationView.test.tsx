import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	ReferenceVideoRegistrationView,
	type ReferenceVideoRegistrationViewProps,
} from "./ReferenceVideoRegistrationView";

const baseProps: ReferenceVideoRegistrationViewProps = {
	breadcrumbs: [{ label: "制作基準" }],
	form: { file: null, durationText: "", kind: "finished" },
	errors: { file: null, duration: null },
	isSaving: false,
	failureMessage: null,
	onSelectFile: () => {},
	onChangeDuration: () => {},
	onSubmit: () => {},
	onCancel: () => {},
};

const render = (props: Partial<ReferenceVideoRegistrationViewProps>) =>
	renderToStaticMarkup(
		<ReferenceVideoRegistrationView {...baseProps} {...props} />,
	);

describe("ReferenceVideoRegistrationView", () => {
	it("offers only MP4 and MOV files in the picker and says so", () => {
		const markup = render({});
		expect(markup).toContain('accept=".mp4,.mov,video/mp4,video/quicktime"');
		expect(markup).toContain("MP4、MOV");
		expect(markup).toContain("未選択");
	});

	it("shows the chosen file name", () => {
		const markup = render({
			form: {
				file: new File(["x"], "reference-example.mp4", { type: "video/mp4" }),
				durationText: "00:09:00",
				kind: "finished",
			},
		});
		expect(markup).toContain("reference-example.mp4");
	});

	it("shows the validation messages for the file and the length", () => {
		const markup = render({
			errors: {
				file: "動画のファイルを選んでください。",
				duration: "00:00:00 の形で、1 秒以上を入力してください。",
			},
		});
		expect(markup).toContain("動画のファイルを選んでください。");
		expect(markup).toContain("1 秒以上を入力してください。");
	});

	it("offers a cancel action instead of register while the upload runs", () => {
		const uploading = render({ isSaving: true });
		expect(uploading).toContain("送信を取りやめる");
		expect(uploading).toContain("送信しています。");
		expect(render({})).toContain("登録");
	});

	it("shows a failure as an alert", () => {
		const markup = render({ failureMessage: "登録できませんでした。" });
		expect(markup).toContain('role="alert"');
		expect(markup).toContain("登録できませんでした。");
	});
});
