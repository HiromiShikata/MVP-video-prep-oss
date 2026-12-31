import { useState } from "react";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import { SubtitleEditorView } from "./adapter/presentation/SubtitleEditorView";
import {
	useClipSubtitleChanges,
	useClipSubtitles,
} from "./adapter/repository/useClipSubtitles";
import type { ClipSubtitlesResponse } from "./domain/api";
import {
	addSubtitleLine,
	type EditableSubtitleLine,
	parseEditableSubtitleLines,
	removeSubtitleLine,
	type SubtitleLineField,
	toEditableSubtitleLines,
	updateSubtitleLine,
} from "./domain/subtitleLineEdit";

export type ClipSubtitlesScreenProps = {
	tenantId: string;
	clipCandidateId: string;
};

type WorkspaceProps = {
	tenantId: string;
	data: ClipSubtitlesResponse;
	reload: () => void;
	changes: ReturnType<typeof useClipSubtitleChanges>;
};

/** Holds the lines being edited. It is mounted only once the subtitles are loaded. */
function SubtitleWorkspace({
	tenantId,
	data,
	reload,
	changes,
}: WorkspaceProps) {
	const [lines, setLines] = useState<ReadonlyArray<EditableSubtitleLine>>(() =>
		toEditableSubtitleLines(data.lines),
	);
	const [lineErrors, setLineErrors] = useState<
		Readonly<Record<number, string>>
	>({});
	const [notice, setNotice] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);

	/** Sends one change, then reloads so the view shows the saved state. */
	const runChange = (change: () => Promise<unknown>, failure: string) => {
		setIsBusy(true);
		setNotice(null);
		change().then(
			() => {
				setIsBusy(false);
				reload();
			},
			(error: unknown) => {
				setIsBusy(false);
				setNotice(mutationFailureMessage(error, failure));
			},
		);
	};

	const save = () => {
		const parsed = parseEditableSubtitleLines(lines);
		if (!parsed.ok) {
			setLineErrors(parsed.errors);
			setNotice("保存できない行があります。");
			return;
		}
		setLineErrors({});
		runChange(
			() => changes.saveLines({ lines: parsed.lines }),
			"字幕を保存できませんでした。",
		);
	};

	return (
		<SubtitleEditorView
			state={{ status: "loaded", data }}
			lines={lines}
			lineErrors={lineErrors}
			notice={notice}
			isBusy={isBusy}
			breadcrumbs={[
				{
					label: "素材",
					href: routePaths.tenantSection(tenantId, "source-media"),
				},
				{
					label: "切り抜き候補",
					href: routePaths.clipCandidates(
						tenantId,
						data.clipCandidate.sourceMediaId,
					),
				},
				{ label: "字幕の編集" },
			]}
			onRetry={reload}
			onCreateDraft={() =>
				runChange(() => changes.createDraft(), "下書きを作成できませんでした。")
			}
			onSave={save}
			onLineChange={(index, field: SubtitleLineField, value) =>
				setLines(updateSubtitleLine(lines, index, field, value))
			}
			onAddLine={() => setLines(addSubtitleLine(lines))}
			onRemoveLine={(index) => {
				setLines(removeSubtitleLine(lines, index));
				setLineErrors({});
			}}
		/>
	);
}

export function ClipSubtitlesScreen({
	tenantId,
	clipCandidateId,
}: ClipSubtitlesScreenProps) {
	const subtitles = useClipSubtitles(tenantId, clipCandidateId);
	const changes = useClipSubtitleChanges(tenantId, clipCandidateId);
	if (subtitles.state.status !== "loaded") {
		return (
			<SubtitleEditorView
				state={subtitles.state}
				lines={[]}
				lineErrors={{}}
				notice={null}
				isBusy={false}
				breadcrumbs={[
					{
						label: "素材",
						href: routePaths.tenantSection(tenantId, "source-media"),
					},
					{ label: "字幕の編集" },
				]}
				onRetry={subtitles.reload}
				onCreateDraft={() => undefined}
				onSave={() => undefined}
				onLineChange={() => undefined}
				onAddLine={() => undefined}
				onRemoveLine={() => undefined}
			/>
		);
	}
	return (
		<SubtitleWorkspace
			tenantId={tenantId}
			data={subtitles.state.data}
			reload={subtitles.reload}
			changes={changes}
		/>
	);
}
