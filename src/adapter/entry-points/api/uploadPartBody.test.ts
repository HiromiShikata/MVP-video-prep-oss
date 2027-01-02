import { describe, expect, it } from "vitest";
import { readUploadPartBody } from "./uploadPartBody";

const chunked = (
	chunks: readonly Uint8Array[],
	pulled: { count: number },
): ReadableStream<Uint8Array> => {
	let index = 0;
	return new ReadableStream<Uint8Array>(
		{
			pull(controller) {
				pulled.count += 1;
				const chunk = chunks[index];
				index += 1;
				if (chunk === undefined) controller.close();
				else controller.enqueue(chunk);
			},
		},
		{ highWaterMark: 0 },
	);
};

describe("readUploadPartBody", () => {
	it("refuses by Content-Length before reading any of the body", async () => {
		const pulled = { count: 0 };
		const request = new Request("https://example.test/part", {
			method: "PUT",
			headers: { "content-length": "9" },
			body: chunked([new Uint8Array(9)], pulled),
			duplex: "half",
		} as RequestInit);
		expect(await readUploadPartBody(request, 8)).toBeNull();
		expect(pulled.count).toBe(0);
	});

	it("counts the bytes when Content-Length is absent and stops past the limit", async () => {
		const pulled = { count: 0 };
		const chunks = [new Uint8Array(5), new Uint8Array(5), new Uint8Array(5)];
		const request = new Request("https://example.test/part", {
			method: "PUT",
			body: chunked(chunks, pulled),
			duplex: "half",
		} as RequestInit);
		expect(await readUploadPartBody(request, 8)).toBeNull();
		expect(pulled.count).toBeLessThan(chunks.length + 1);
	});

	it("returns the bytes of a body exactly at the limit", async () => {
		const request = new Request("https://example.test/part", {
			method: "PUT",
			body: new Uint8Array([1, 2, 3, 4]),
		});
		expect(await readUploadPartBody(request, 4)).toEqual(
			new Uint8Array([1, 2, 3, 4]),
		);
	});

	it("returns an empty array for a request without a body", async () => {
		const request = new Request("https://example.test/part", { method: "PUT" });
		expect(await readUploadPartBody(request, 4)).toEqual(new Uint8Array(0));
	});

	it("refuses a body with a small Content-Length that carries more bytes", async () => {
		const pulled = { count: 0 };
		const request = new Request("https://example.test/part", {
			method: "PUT",
			headers: { "content-length": "2" },
			body: chunked([new Uint8Array(5)], pulled),
			duplex: "half",
		} as RequestInit);
		expect(await readUploadPartBody(request, 4)).toBeNull();
	});
});
