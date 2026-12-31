import {
	ALL_FORMATS,
	BlobSource,
	BufferTarget,
	Conversion,
	Input,
	Output,
	WavOutputFormat,
} from "mediabunny";
import type { AudioChunkPlan } from "../../domain/audioChunks";

/** The audio sample rate and channel count the transcription needs. */
const TARGET_SAMPLE_RATE = 16000;
const TARGET_CHANNELS = 1;

export type AudioCheck =
	{ ok: true; durationSeconds: number } | { ok: false; message: string };

const NO_AUDIO_MESSAGE =
	"この動画には音声がありません。音声のある動画を選んでください。";
const UNDECODABLE_MESSAGE =
	"この動画の音声の形式は、このブラウザでは読み込めません。別の形式の動画を選んでください。";
const UNREADABLE_MESSAGE =
	"動画を読み込めませんでした。別のファイルを選んでください。";

/**
 * Reads the video in the browser: it must have an audio track the browser can
 * decode. Returns the duration the browser reads from the file.
 */
export const checkAudioTrack = async (file: Blob): Promise<AudioCheck> => {
	const input = new Input({
		formats: ALL_FORMATS,
		source: new BlobSource(file),
	});
	try {
		const track = await input.getPrimaryAudioTrack();
		if (track === null) {
			return { ok: false, message: NO_AUDIO_MESSAGE };
		}
		if (!(await track.canDecode())) {
			return { ok: false, message: UNDECODABLE_MESSAGE };
		}
		return { ok: true, durationSeconds: await input.computeDuration() };
	} catch {
		return { ok: false, message: UNREADABLE_MESSAGE };
	} finally {
		input.dispose();
	}
};

/**
 * Converts one chunk of the video's audio to 16 kHz mono WAV bytes. The video
 * track is dropped from the output.
 */
export const extractAudioChunk = async (
	file: Blob,
	chunk: AudioChunkPlan,
): Promise<Uint8Array> => {
	const input = new Input({
		formats: ALL_FORMATS,
		source: new BlobSource(file),
	});
	try {
		const target = new BufferTarget();
		const output = new Output({ format: new WavOutputFormat(), target });
		const conversion = await Conversion.init({
			input,
			output,
			video: { discard: true },
			audio: {
				numberOfChannels: TARGET_CHANNELS,
				sampleRate: TARGET_SAMPLE_RATE,
			},
			trim: {
				start: chunk.startMs / 1000,
				end: (chunk.startMs + chunk.durationMs) / 1000,
			},
		});
		if (!conversion.isValid) {
			throw new Error(`Audio chunk ${chunk.index} cannot be converted`);
		}
		await conversion.execute();
		if (target.buffer === null) {
			throw new Error(`Audio chunk ${chunk.index} produced no output`);
		}
		return new Uint8Array(target.buffer);
	} finally {
		input.dispose();
	}
};
