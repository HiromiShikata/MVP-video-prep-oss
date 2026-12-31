import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type {
	ExportCreateRequest,
	ExportHistoryItem,
	ExportsResponse,
} from "../../domain/api";

const exportsPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/exports`;

/** Loads `GET /api/tenants/{tenantId}/exports`. */
export const useExports = (tenantId: string) =>
	useApiResource<ExportsResponse>(
		exportsPath(tenantId),
		"書き出しを読み込めませんでした。",
	);

/** Starts one export job; a failed job is started again with the same request. */
export const useExportChanges = (tenantId: string) => ({
	createExport: (request: ExportCreateRequest) =>
		browserApiClient.request<ExportHistoryItem>({
			method: "POST",
			path: exportsPath(tenantId),
			body: request,
		}),
});

/** The path a completed export file is downloaded from. */
export const exportDownloadPath = (
	tenantId: string,
	exportId: string,
): string => `${exportsPath(tenantId)}/${encodeURIComponent(exportId)}`;
