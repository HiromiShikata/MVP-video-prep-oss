import { useState } from "react";
import { parseSubtitleMilliseconds } from "../../format/timecode";
import type { SessionState } from "../../session/session";
import { canOperate } from "../../session/session";
import type {
	PlaybackRequest,
	SubtitleCue,
} from "../../components/media/playback";
import { sourceMediaContentPath } from "../../api/sourceMediaContent";
import type { SubtitlePosition } from "../../../../src/domain/entity/styleGuideRule";
import { useClipChecks } from "../clip-checks/adapter/repository/useClipChecks";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import { SubtitleEditorView } from "./adapter/presentation/SubtitleEditorView";
import {
	useClipSubtitleChanges,
	useClipSubtitles,
} from "./adapter/repository/useClipSubtitles";
import type { ClipSubtitlesResponse } from "./domain/api";
import {
	DEFAULT_SUBTITLE_POSITION,
	subtitlePositionOf,
} from "./domain/subtitlePosition";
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
	session: SessionState;
};

type WorkspaceProps = {
	tenantId: string;
	canEdit: boolean;
	data: ClipSubtitlesResponse;
	subtitlePosition: SubtitlePosition;
	reload: () => void;
	changes: ReturnType<typeof useClipSubtitleChanges>;
};

/** The saved lines on the source video's timeline: the clip starts at its candidate's start. */
const cuesOf = (data: ClipSubtitlesResponse): ReadonlyArray<SubtitleCue> =>
	data.lines.map((line) => ({
		startSeconds: data.clipCandidate.startSeconds + line.startMs / 1000,
		endSeconds: data.clipCandidate.startSeconds + line.endMs / 1000,
		text: line.text,
	}));

/** Holds the lines being edited. It is mounted only once the subtitles are loaded. */
function SubtitleWorkspace({
	tenantId,
	canEdit,
	data,
	subtitlePosition,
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
	const [playback, setPlayback] = useState<PlaybackRequest | null>(null);

	/** Plays the range from the line's start to the end of the clip. */
	const playLine = (index: number) => {
		const line = lines[index];
		const startMs =
			line === undefined ? null : parseSubtitleMilliseconds(line.startText);
		if (startMs === null) {
			setNotice("再生する行の開始時刻を 00:00:00,000 の形で入力してください。");
			return;
		}
		setNotice(null);
		setPlayback({
			startSeconds: data.clipCandidate.startSeconds + startMs / 1000,
			endSeconds: data.clipCandidate.endSeconds,
		});
	};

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
			canEdit={canEdit}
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
			sourceMediaUrl={sourceMediaContentPath(
				tenantId,
				data.clipCandidate.sourceMediaId,
			)}
			playback={playback}
			cues={cuesOf(data)}
			subtitlePosition={subtitlePosition}
			onPlayLine={playLine}
		/>
	);
}

export function ClipSubtitlesScreen({
	tenantId,
	clipCandidateId,
	session,
}: ClipSubtitlesScreenProps) {
	const canEdit = canOperate(session, "clip_subtitle", "edit");
	const subtitles = useClipSubtitles(tenantId, clipCandidateId);
	const changes = useClipSubtitleChanges(tenantId, clipCandidateId);
	const checks = useClipChecks(tenantId, clipCandidateId);
	const subtitlePosition =
		checks.state.status === "loaded"
			? subtitlePositionOf(checks.state.data.items.map((row) => row.rule))
			: DEFAULT_SUBTITLE_POSITION;
	if (subtitles.state.status !== "loaded") {
		return (
			<SubtitleEditorView
				state={subtitles.state}
				lines={[]}
				lineErrors={{}}
				notice={null}
				isBusy={false}
				canEdit={canEdit}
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
				sourceMediaUrl=""
				playback={null}
				cues={[]}
				subtitlePosition={DEFAULT_SUBTITLE_POSITION}
				onPlayLine={() => undefined}
			/>
		);
	}
	return (
		<SubtitleWorkspace
			canEdit={canEdit}
			tenantId={tenantId}
			data={subtitles.state.data}
			subtitlePosition={subtitlePosition}
			reload={subtitles.reload}
			changes={changes}
		/>
	);
}
