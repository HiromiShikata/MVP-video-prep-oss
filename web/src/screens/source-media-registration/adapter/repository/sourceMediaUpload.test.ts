import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import {
	SourceMediaPartError,
	SourceMediaUploadCancelledError,
	uploadSourceMedia,
} from "./sourceMediaUpload";

type Handler = (request: ApiRequest, index: number) => Promise<unknown>;

const fakeClient = (handler: Handler) => {
	const requests: ApiRequest[] = [];
	const client: ApiClient = {
		request: async <T>(request: ApiRequest): Promise<T> => {
			requests.push(request);
			return (await handler(request, requests.length)) as T;
		},
	};
	return { client, requests };
};

const created = { id: "m1", tenantId: "t1" };
const base = "/api/tenants/t1/source-media";
const uploadPath = `${base}/m1/upload-parts`;

const input = (
	overrides: Partial<Parameters<typeof uploadSourceMedia>[1]> = {},
) => ({
	tenantId: "t1",
	name: "Example recording",
	durationSeconds: 90,
	contentType: "video/mp4" as const,
	file: new Blob([new Uint8Array(25)]),
	partBytes: 10,
	extractChunk: async () => new Uint8Array([1, 2]),
	signal: new AbortController().signal,
	onPartsUploaded: () => {},
	...overrides,
});

describe("uploadSourceMedia", () => {
	it("registers, starts, sends each part in order, then completes", async () => {
		const progress: Array<[number, number]> = [];
		const { client, requests } = fakeClient(async (request) =>
			request.path === base ? created : undefined,
		);
		await uploadSourceMedia(
			client,
			input({ onPartsUploaded: (done, total) => progress.push([done, total]) }),
		);
		expect(
			requests.map((request) => `${request.method} ${request.path}`),
		).toEqual([
			`POST ${base}`,
			`POST ${uploadPath}`,
			`PUT ${uploadPath}/1`,
			`PUT ${uploadPath}/2`,
			`PUT ${uploadPath}/3`,
			`POST ${uploadPath}/complete`,
			`POST ${base}/m1/audio-chunks/0?startMs=0&durationMs=60000`,
			`POST ${base}/m1/audio-chunks/1?startMs=60000&durationMs=30000`,
			`POST ${base}/m1/transcript`,
		]);
		expect(requests[0]?.body).toEqual({
			name: "Example recording",
			durationSeconds: 90,
			rightsConfirmed: true,
			contentType: "video/mp4",
		});
		expect(progress).toEqual([
			[1, 3],
			[2, 3],
			[3, 3],
		]);
	});

	it("sends each part as the bytes of its own range", async () => {
		const { client, requests } = fakeClient(async (request) =>
			request.path === base ? created : undefined,
		);
		await uploadSourceMedia(client, input());
		const sizes = requests
			.filter((request) => request.method === "PUT")
			.map((request) => (request.rawBody as Blob).size);
		expect(sizes).toEqual([10, 10, 5]);
	});

	it("reports the part that failed and stops the upload on the server", async () => {
		const { client, requests } = fakeClient(async (request) => {
			if (request.path === base) return created;
			if (request.path === `${uploadPath}/2`) throw new Error("rejected");
			return undefined;
		});
		await expect(uploadSourceMedia(client, input())).rejects.toMatchObject({
			name: "SourceMediaPartError",
			partNumber: 2,
		});
		expect(requests.at(-1)).toMatchObject({
			method: "DELETE",
			path: uploadPath,
		});
		expect(requests.some((request) => request.path.endsWith("/complete"))).toBe(
			false,
		);
	});

	it("reports a cancelled upload as cancelled, not as a failed part", async () => {
		const controller = new AbortController();
		const { client, requests } = fakeClient(async (request) => {
			if (request.path === base) return created;
			if (request.path === `${uploadPath}/1`) {
				controller.abort();
				throw new Error("aborted");
			}
			return undefined;
		});
		await expect(
			uploadSourceMedia(client, input({ signal: controller.signal })),
		).rejects.toBeInstanceOf(SourceMediaUploadCancelledError);
		expect(requests.at(-1)).toMatchObject({
			method: "DELETE",
			path: uploadPath,
		});
	});

	it("keeps both errors when the upload cannot be stopped on the server", async () => {
		const { client } = fakeClient(async (request) => {
			if (request.path === base) return created;
			if (request.path === `${uploadPath}/1`) throw new Error("part failed");
			if (request.method === "DELETE") throw new Error("stop failed");
			return undefined;
		});
		const error = await uploadSourceMedia(client, input()).catch(
			(caught: unknown) => caught,
		);
		expect(error).toBeInstanceOf(AggregateError);
		expect((error as AggregateError).errors).toHaveLength(2);
		expect((error as AggregateError).errors[0]).toBeInstanceOf(
			SourceMediaPartError,
		);
	});
});
