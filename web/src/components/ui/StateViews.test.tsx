import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";

describe("state views", () => {
	it("LoadingState announces progress as a status region", () => {
		const markup = renderToStaticMarkup(<LoadingState />);
		expect(markup).toContain('role="status"');
		expect(markup).toContain("読み込み中です");
		expect(markup).toContain("animate-spin");
	});

	it("ErrorState is an alert and offers a retry button only when given a handler", () => {
		const withRetry = renderToStaticMarkup(
			<ErrorState message="失敗しました" onRetry={() => {}} />,
		);
		expect(withRetry).toContain('role="alert"');
		expect(withRetry).toContain("失敗しました");
		expect(withRetry).toContain("再読み込み");

		const withoutRetry = renderToStaticMarkup(
			<ErrorState message="失敗しました" />,
		);
		expect(withoutRetry).not.toContain("再読み込み");
	});

	it("EmptyState shows the title, the description and the optional action", () => {
		const markup = renderToStaticMarkup(
			<EmptyState
				title="まだありません"
				description="作成してください"
				action={<button type="button">作成</button>}
			/>,
		);
		expect(markup).toContain("まだありません");
		expect(markup).toContain("作成してください");
		expect(markup).toContain(">作成<");
	});
});
