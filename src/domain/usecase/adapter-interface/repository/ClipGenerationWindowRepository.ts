export interface ClipGenerationWindowRepository {
	markDone(
		tenantId: string,
		sourceMediaId: string,
		windowIndex: number,
	): Promise<void>;
	findDoneIndexes(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly number[]>;
}
