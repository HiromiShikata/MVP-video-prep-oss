import { fail, succeed, type DomainResult } from "../../result";
import type { Timestamp } from "../../entity/timestamp";
import type { ProcessingState } from "../../entity/processingState";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaDataRepository } from "../adapter-interface/repository/SourceMediaDataRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";

export type DeleteExpiredSourceMediaError = {
	errors: readonly { sourceMediaId: string; message: string }[];
};

// Only media whose processing is running is kept. Waiting media has not started, so nothing can still read it.
const isInProgress = (processingState: ProcessingState): boolean =>
	processingState.kind === "processing";

export const deleteExpiredSourceMedia = async (
	deps: {
		sourceMedia: Pick<SourceMediaRepository, "findExpired" | "delete">;
		mediaData: Pick<
			SourceMediaDataRepository,
			"listStoredFileKeys" | "deleteStoredRows"
		>;
		files: Pick<FileStorage, "delete">;
	},
	input: { now: Timestamp },
): Promise<
	DomainResult<
		{ deletedSourceMediaIds: readonly string[] },
		DeleteExpiredSourceMediaError
	>
> => {
	const expired = (await deps.sourceMedia.findExpired(input.now)).filter(
		(media) => !isInProgress(media.processingState),
	);
	const deletedSourceMediaIds: string[] = [];
	const errors: { sourceMediaId: string; message: string }[] = [];
	for (const media of expired) {
		try {
			const storedKeys = await deps.mediaData.listStoredFileKeys(
				media.tenantId,
				media.id,
			);
			for (const fileKey of new Set([media.fileKey, ...storedKeys])) {
				await deps.files.delete(fileKey);
			}
			await deps.mediaData.deleteStoredRows(media.tenantId, media.id);
			await deps.sourceMedia.delete(media.id);
			deletedSourceMediaIds.push(media.id);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			console.error("source media retention deletion failed", {
				sourceMediaId: media.id,
				tenantId: media.tenantId,
				message,
			});
			errors.push({ sourceMediaId: media.id, message });
		}
	}
	return errors.length > 0
		? fail({ errors })
		: succeed({ deletedSourceMediaIds });
};
