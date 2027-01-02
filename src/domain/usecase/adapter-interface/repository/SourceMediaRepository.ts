import type { SourceMedia } from "../../../entity/sourceMedia";
import type { Timestamp } from "../../../entity/timestamp";
export type SourceMediaUploadSession = {
	storageUploadId: string;
	uploadedParts: readonly {
		partNumber: number;
		etag: string;
		sizeBytes: number;
	}[];
};
export interface SourceMediaRepository {
	findById(
		tenantId: string,
		sourceMediaId: string,
	): Promise<SourceMedia | null>;
	findExpired(now: Timestamp): Promise<readonly SourceMedia[]>;
	save(sourceMedia: SourceMedia): Promise<void>;
	delete(sourceMediaId: string): Promise<void>;
	findAll(tenantId: string): Promise<readonly SourceMedia[]>;
	findUploadSession(
		tenantId: string,
		sourceMediaId: string,
	): Promise<SourceMediaUploadSession | null>;
	saveUploadSession(
		tenantId: string,
		sourceMediaId: string,
		session: SourceMediaUploadSession,
	): Promise<void>;
	deleteUploadSession(tenantId: string, sourceMediaId: string): Promise<void>;
}
