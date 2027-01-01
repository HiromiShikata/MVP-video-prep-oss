import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	ReferenceVideoRegistrationView,
	type ReferenceVideoRegistrationViewProps,
} from "./ReferenceVideoRegistrationView";

const baseProps: ReferenceVideoRegistrationViewProps = {
	breadcrumbs: [{ label: "制作基準" }],
	form: { file: null, durationSeconds: null, kind: "finished" },
	errors: { file: null, duration: null },
	isSaving: false,
	failureMessage: null,
	draft: { status: "idle" },
	onSelectFile: () => {},
	onSubmit: () => {},
	onCancel: () => {},
	onRetryDraft: () => {},
	onOpenStyleGuide: () => {},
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
				durationSeconds: 540,
				kind: "finished",
			},
		});
		expect(markup).toContain("reference-example.mp4");
	});

	it("shows the length read from the file as text, with no typed input", () => {
		const markup = render({
			form: {
				file: new File(["x"], "reference-example.mp4", { type: "video/mp4" }),
				durationSeconds: 540,
				kind: "finished",
			},
		});
		expect(markup).toContain("00:09:00");
		expect(markup).not.toContain('name="duration"');
		expect(markup).not.toContain('id="reference-video-duration"');
	});

	it("says the length is being read while the file's metadata loads", () => {
		const markup = render({
			form: {
				file: new File(["x"], "reference-example.mp4", { type: "video/mp4" }),
				durationSeconds: null,
				kind: "finished",
			},
		});
		expect(markup).toContain("読み取り中");
	});

	it("shows the validation messages for the file and the length", () => {
		const markup = render({
			errors: {
				file: "動画のファイルを選んでください。",
				duration:
					"動画の尺を読み取れませんでした。1 秒以上の動画を選び直してください。",
			},
		});
		expect(markup).toContain("動画のファイルを選んでください。");
		expect(markup).toContain("1 秒以上の動画を選び直してください。");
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

	it("shows a failed rule proposal reason and a rerun action", () => {
		const markup = render({
			...({
				failureReasonCode: "service_failed",
				onRerun: () => {},
			} as unknown as ReferenceVideoRegistrationViewProps),
			failureMessage: "AI サービスで処理に失敗しました。再実行できます。",
		});
		expect(markup).toContain(
			"AI サービスで処理に失敗しました。再実行できます。",
		);
		expect(markup).toContain(">再実行<");
	});

	it("shows the draft in progress as a status, with no run again action", () => {
		const markup = render({ draft: { status: "drafting" } });
		expect(markup).toContain("案を作成しています。");
		expect(markup).not.toContain("案を作り直す");
	});

	it("keeps the video registered after a failed draft, with the reason and a way to run it again", () => {
		const markup = render({
			draft: { status: "failed", message: "案を作成できませんでした。" },
		});
		expect(markup).toContain("参考動画は登録されています。");
		expect(markup).toContain("案を作成できませんでした。");
		expect(markup).toContain("案を作り直す");
	});
});
