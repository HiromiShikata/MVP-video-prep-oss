import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";

export interface Env {
	DB: D1Database;
	MEDIA: R2Bucket;
	AI: Ai;
	/** Optional: the application-wide audio minutes transcribed per UTC day; unset means the default of 180. */
	TRANSCRIPTION_DAILY_LIMIT_MINUTES?: string;
}

export type WorkerEnv = Env & {
	CLIP_QUEUE: Queue<ClipJobMessage>;
};
