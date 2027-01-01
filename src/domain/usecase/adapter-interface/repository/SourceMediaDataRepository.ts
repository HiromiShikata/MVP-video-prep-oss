export interface SourceMediaDataRepository {
	listStoredFileKeys(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly string[]>;
	deleteStoredRows(tenantId: string, sourceMediaId: string): Promise<void>;
}
