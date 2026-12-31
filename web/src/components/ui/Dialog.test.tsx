import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog, shouldCloseOnKey } from "./Dialog";

describe("shouldCloseOnKey", () => {
	it.each<{ key: string; expected: boolean }>([
		{ key: "Escape", expected: true },
		{ key: "Enter", expected: false },
		{ key: "Tab", expected: false },
	])("$key closes: $expected", ({ key, expected }) => {
		expect(shouldCloseOnKey(key)).toBe(expected);
	});
});

describe("Dialog", () => {
	it("renders a labelled modal dialog when open", () => {
		const markup = renderToStaticMarkup(
			<Dialog isOpen title="確認" onClose={() => {}}>
				本文
			</Dialog>,
		);
		expect(markup).toContain('role="dialog"');
		expect(markup).toContain('aria-modal="true"');
		expect(markup).toContain('aria-labelledby="dialog-title"');
		expect(markup).toContain('id="dialog-title"');
		expect(markup).toContain(">確認<");
		expect(markup).toContain("本文");
	});

	it("renders nothing when closed", () => {
		const markup = renderToStaticMarkup(
			<Dialog isOpen={false} title="確認" onClose={() => {}}>
				本文
			</Dialog>,
		);
		expect(markup).toBe("");
	});
});
