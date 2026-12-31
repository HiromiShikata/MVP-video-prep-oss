export type StaleProcessingCandidate = {
	tenantId: string;
	sourceMediaId: string;
};

export interface StaleProcessingRepository {
	findStaleProcessing(
		queuedBeforeIso: string,
	): Promise<readonly StaleProcessingCandidate[]>;
}
