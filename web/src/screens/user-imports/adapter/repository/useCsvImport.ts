import { ApiError } from "../../../../api/apiClient";
import {
	defaultRecordClient,
	tenantPath,
	type RecordClient,
} from "../../../../api/tenantRecords";
import type { CsvImportKind, CsvImportResult } from "../../domain/csvImport";

export type CsvImportResponse = {
	import: { registeredCount: number };
};

/**
 * `POST /api/tenants/{tenantId}/user-imports` with `{kind, csv}`. A file with a
 * faulty row is answered with 422 `validation_failed` and its `rows`, and
 * nothing is registered. A correct file is answered with 201 and `registeredCount`.
 */
export const registerCsvImport = (
	tenantId: string,
	kind: CsvImportKind,
	csv: string,
	client: RecordClient = defaultRecordClient,
): Promise<CsvImportResponse> =>
	client.request<CsvImportResponse>({
		method: "POST",
		path: tenantPath(tenantId, "user-imports"),
		body: { kind, csv },
	});

/** Turns a failed check or import into the result the screen shows. */
export const csvImportFailureOf = (error: unknown): CsvImportResult => {
	if (error instanceof ApiError && error.rows.length > 0) {
		return {
			status: "invalid",
			rows: error.rows.map((row) => ({
				lineNumber: row.lineNumber,
				reason: row.reason,
			})),
		};
	}
	if (error instanceof ApiError && error.status === 0) {
		return {
			status: "failed",
			message: "通信できませんでした。時間をおいて再度お試しください。",
		};
	}
	return {
		status: "failed",
		message:
			"CSV を確認できませんでした。ファイルの内容を確かめて、再度お試しください。",
	};
};
