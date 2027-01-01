import { useEffect, useRef, useState } from "react";
import type { SubtitlePosition } from "../../../../src/domain/entity/styleGuideRule";
import { formatClipTime } from "../../format/timecode";
import {
	activeCueText,
	cuesToWebVtt,
	hasReachedEnd,
	overlayPositionClass,
	type PlaybackRequest,
	type SubtitleCue,
} from "./playback";

export type SourceVideoPlayerProps = {
	/** The registered video, served with HTTP Range support. */
	src: string;
	/** The accessible name of the video. */
	label: string;
	/** The range to show; a new object seeks the player to its start. */
	playback: PlaybackRequest | null;
	/** Subtitle lines on the video's timeline, shown over the picture. */
	cues?: ReadonlyArray<SubtitleCue>;
	/** Where the subtitle overlay sits, as the style guide sets it. */
	subtitlePosition?: SubtitlePosition;
};

const unplayableMessage =
	"この動画はこのブラウザでは再生できません。別のブラウザで開いてください。";

/** One video with playback controls, a current time, and a subtitle overlay. */
export function SourceVideoPlayer({
	src,
	label,
	playback,
	cues = [],
	subtitlePosition = "bottom",
}: SourceVideoPlayerProps) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const endSecondsRef = useRef<number | null>(null);
	const [seconds, setSeconds] = useState(0);
	const [durationSeconds, setDurationSeconds] = useState(0);
	const [isUnplayable, setIsUnplayable] = useState(false);

	useEffect(() => {
		const video = videoRef.current;
		if (playback === null || video === null) {
			return;
		}
		endSecondsRef.current = playback.endSeconds;
		video.currentTime = playback.startSeconds;
	}, [playback]);

	const overlayText = activeCueText(cues, seconds);

	return (
		<div className="flex flex-col gap-3">
			<div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
				{isUnplayable ? (
					<p role="alert" className="p-4 text-center text-base text-danger">
						{unplayableMessage}
					</p>
				) : (
					<video
						ref={videoRef}
						src={src}
						aria-label={label}
						controls
						preload="metadata"
						playsInline
						className="size-full object-contain [&::cue]:invisible"
						onError={() => setIsUnplayable(true)}
						onLoadedMetadata={(event) =>
							setDurationSeconds(event.currentTarget.duration)
						}
						onTimeUpdate={(event) => {
							const video = event.currentTarget;
							setSeconds(video.currentTime);
							if (hasReachedEnd(video.currentTime, endSecondsRef.current)) {
								video.pause();
							}
						}}
					>
						<track
							kind="captions"
							srcLang="ja"
							label="字幕"
							default={cues.length > 0}
							src={`data:text/vtt;charset=utf-8,${encodeURIComponent(cuesToWebVtt(cues))}`}
						/>
					</video>
				)}
				{overlayText === null || isUnplayable ? null : (
					<p
						className={`pointer-events-none absolute inset-x-3 text-center text-base font-bold text-white drop-shadow ${overlayPositionClass[subtitlePosition]}`}
					>
						{overlayText}
					</p>
				)}
			</div>
			<p className="text-base tabular-nums text-muted-foreground">
				{formatClipTime(seconds)} / {formatClipTime(durationSeconds)}
			</p>
		</div>
	);
}
