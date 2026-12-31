import type { SourceMedia } from "../../../entity/sourceMedia";
import type { Timestamp } from "../../../entity/timestamp";

export interface SourceMediaRepository {
	findById(
		tenantId: string,
		sourceMediaId: string,
	): Promise<SourceMedia | null>;
	findExpired(now: Timestamp): Promise<readonly SourceMedia[]>;
	save(sourceMedia: SourceMedia): Promise<void>;
	delete(sourceMediaId: string): Promise<void>;
}
