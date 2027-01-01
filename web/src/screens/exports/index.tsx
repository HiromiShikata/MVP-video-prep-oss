import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import type { ClipExportFormat } from "../../../../src/domain/entity/clipExportJob";
import { ExportsView } from "./adapter/presentation/ExportsView";
import { useExportChanges, useExports } from "./adapter/repository/useExports";
import type { ExportCreateRequest, ExportHistoryItem } from "./domain/api";
import {
	exportDownloadPath,
	exportFailureNotice,
	toggleExportCandidate,
} from "./domain/exportJob";
import { canOperate, type SessionState } from "../../session/session";

export type ExportsScreenProps = {
	tenantId: string;
	session: SessionState;
};

export function ExportsScreen({ tenantId, session }: ExportsScreenProps) {
	const exports = useExports(tenantId);
	const changes = useExportChanges(tenantId);
	const [format, setFormat] = useState<ClipExportFormat>("srt");
	const [selectedIds, setSelectedIds] = useState<ReadonlyArray<string>>([]);
	const [notice, setNotice] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);

	/** Starts one export job, then reloads the history so it shows the job. */
	const startExport = (request: ExportCreateRequest, failure: string) => {
		setIsBusy(true);
		setNotice(null);
		changes.createExport(request).then(
			() => {
				setIsBusy(false);
				exports.reload();
			},
			(error: unknown) => {
				setIsBusy(false);
				setNotice(
					exportFailureNotice(
						error instanceof ApiError ? error.code : undefined,
						mutationFailureMessage(error, failure),
					),
				);
			},
		);
	};

	return (
		<ExportsView
			canExecute={canOperate(session, "export", "execute")}
			state={exports.state}
			format={format}
			selectedIds={selectedIds}
			notice={notice}
			isBusy={isBusy}
			downloadPath={(exportId) => exportDownloadPath(tenantId, exportId)}
			onRetry={exports.reload}
			onFormatChange={setFormat}
			onToggleCandidate={(candidateId) =>
				setSelectedIds(toggleExportCandidate(selectedIds, candidateId))
			}
			onStartExport={() =>
				startExport(
					{ format, clipCandidateIds: selectedIds },
					"書き出しを開始できませんでした。",
				)
			}
			onRerun={(job: ExportHistoryItem) =>
				startExport(
					{ format: job.format, clipCandidateIds: job.clipCandidateIds },
					"再実行できませんでした。",
				)
			}
			canRerun={canOperate(session, "export", "execute")}
		/>
	);
}
