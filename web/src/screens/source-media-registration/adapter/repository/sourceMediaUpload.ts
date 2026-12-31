import type { ApiClient } from "../../../../api/apiClient";
import type { SourceMedia } from "../../../../../../src/domain/entity/sourceMedia";
import { planUploadParts } from "../../domain/uploadParts";

export type SourceMediaUploadInput = {
	tenantId: string;
	name: string;
	durationSeconds: number;
	file: Blob;
	partBytes?: number;
	signal: AbortSignal;
	onPartsUploaded: (completedParts: number, totalParts: number) => void;
};

/** A part the server did not accept. The upload is stopped at this part. */
export class SourceMediaPartError extends Error {
	readonly partNumber: number;

	constructor(partNumber: number, cause: unknown) {
		super(`Part ${partNumber} was not uploaded`, { cause });
		this.name = "SourceMediaPartError";
		this.partNumber = partNumber;
	}
}

/** The user stopped the upload. The registration is removed, not kept. */
export class SourceMediaUploadCancelledError extends Error {
	constructor() {
		super("The source media upload was cancelled");
		this.name = "SourceMediaUploadCancelledError";
	}
}

const sourceMediaPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/source-media`;

/**
 * Registers the source media, then sends the file as numbered parts, and
 * completes the upload. The routes are the ones the server defines:
 * `POST source-media`, `POST upload-parts`, `PUT upload-parts/{n}`,
 * `POST upload-parts/complete`, and `DELETE upload-parts` to stop.
 */
export const uploadSourceMedia = async (
	client: ApiClient,
	input: SourceMediaUploadInput,
): Promise<SourceMedia> => {
	const base = sourceMediaPath(input.tenantId);
	const created = await client.request<SourceMedia>({
		method: "POST",
		path: base,
		body: {
			name: input.name,
			durationSeconds: input.durationSeconds,
			rightsConfirmed: true,
		},
		signal: input.signal,
	});
	const uploadPath = `${base}/${encodeURIComponent(created.id)}/upload-parts`;
	try {
		await client.request({
			method: "POST",
			path: uploadPath,
			signal: input.signal,
		});
		const ranges = planUploadParts(input.file.size, input.partBytes);
		let completed = 0;
		for (const range of ranges) {
			if (input.signal.aborted) {
				throw new SourceMediaUploadCancelledError();
			}
			try {
				await client.request({
					method: "PUT",
					path: `${uploadPath}/${range.partNumber}`,
					rawBody: input.file.slice(range.start, range.end),
					signal: input.signal,
				});
			} catch (error) {
				if (input.signal.aborted) {
					throw new SourceMediaUploadCancelledError();
				}
				throw new SourceMediaPartError(range.partNumber, error);
			}
			completed += 1;
			input.onPartsUploaded(completed, ranges.length);
		}
		await client.request({ method: "POST", path: `${uploadPath}/complete` });
		return created;
	} catch (error) {
		await stopUpload(client, uploadPath, error);
		throw error;
	}
};

/**
 * Stops the upload on the server. When the stop itself fails the error is kept
 * alongside the original one, so neither is hidden.
 */
const stopUpload = async (
	client: ApiClient,
	uploadPath: string,
	original: unknown,
): Promise<void> => {
	try {
		await client.request({ method: "DELETE", path: uploadPath });
	} catch (stopError) {
		throw new AggregateError(
			[original, stopError],
			"The upload failed and could not be stopped on the server",
		);
	}
};
