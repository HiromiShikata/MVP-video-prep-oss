import { describe, expect, it } from "vitest";
import { attachmentContentDisposition } from "./contentDisposition";

describe("attachmentContentDisposition", () => {
	it("keeps Unicode names in filename* and neutralizes header injection", () => {
		const cases = [
			{ fileName: "字幕A.srt", decoded: "字幕A.srt", ascii: "__A.srt" },
			{
				fileName: 'bad\r\nname".csv',
				decoded: 'bad\r\nname".csv',
				ascii: "bad__name_.csv",
			},
		];
		for (const item of cases) {
			const header = attachmentContentDisposition(item.fileName);
			const encoded = header.match(/filename\*=UTF-8''([^;]+)/)?.[1];
			expect(encoded).toBeDefined();
			expect(decodeURIComponent(encoded ?? "")).toBe(item.decoded);
			expect(header).toContain(`filename="${item.ascii}"`);
			expect(header).not.toMatch(/[\r\n]/);
		}
	});
});
