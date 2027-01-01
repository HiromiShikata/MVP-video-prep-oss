import { ApiError } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import type { CsvImportKind, CsvImportResult } from "../../domain/csvImport";
import {
	importedInvitationsOf,
	type ImportedInvitation,
} from "../../domain/invitationLink";

export type CsvImportCountResponse = {
	rowCount: number;
};

export type CsvImportRegistrationResult = {
	rowCount: number;
	invitations: ReadonlyArray<ImportedInvitation>;
};

/** The import record and the invitations the API returns after a registration. */
export type CsvImportRegisterResponse = {
	import: { registeredCount: number };
	invitations?: ReadonlyArray<ImportedInvitation>;
};

const importPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/user-imports`;

/**
 * `POST /api/tenants/{tenantId}/user-imports` with `dryRun: true` checks the
 * file and registers nothing. A file with a faulty row is answered with 400 and
 * the rows, and nothing is registered.
 */
export const checkCsvImport = (
	tenantId: string,
	kind: CsvImportKind,
	csv: string,
	roleId: string | null,
): Promise<CsvImportCountResponse> =>
	browserApiClient.request<CsvImportCountResponse>({
		method: "POST",
		path: importPath(tenantId),
		body: { kind, csv, roleId, dryRun: true },
	});

/** The same request with `dryRun: false` registers the checked file. */
export const registerCsvImport = (
	tenantId: string,
	kind: CsvImportKind,
	csv: string,
	roleId: string | null,
): Promise<CsvImportRegistrationResult> =>
	browserApiClient
		.request<CsvImportRegisterResponse>({
			method: "POST",
			path: importPath(tenantId),
			body: { kind, csv, roleId, dryRun: false },
		})
		.then((response) => ({
			rowCount: response.import.registeredCount,
			invitations: importedInvitationsOf(response),
		}));

/** Turns a failed check or import into the result the screen shows. */
export const csvImportFailureOf = (error: unknown): CsvImportResult => {
	if (error instanceof ApiError && error.rows.length > 0) {
		return {
			status: "invalid",
			rows: error.rows.map((row) => ({
				rowNumber: row.rowNumber,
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
