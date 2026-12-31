import { fail, succeed, type DomainResult } from "../../result";
import type { Timestamp } from "../../entity/timestamp";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaDataRepository } from "../adapter-interface/repository/SourceMediaDataRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";

export type DeleteExpiredSourceMediaError = {
	errors: readonly { sourceMediaId: string; message: string }[];
};

export const deleteExpiredSourceMedia = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		mediaData: SourceMediaDataRepository;
		files: FileStorage;
	},
	input: { now: Timestamp },
): Promise<
	DomainResult<
		{ deletedSourceMediaIds: readonly string[] },
		DeleteExpiredSourceMediaError
	>
> => {
	const expired = await deps.sourceMedia.findExpired(input.now);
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
			errors.push({
				sourceMediaId: media.id,
				message: error instanceof Error ? error.message : String(error),
			});
		}
	}
	return errors.length > 0
		? fail({ errors })
		: succeed({ deletedSourceMediaIds });
};
