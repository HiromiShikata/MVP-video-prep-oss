import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";

export interface Env {
	DB: D1Database;
	MEDIA: R2Bucket;
	AI: Ai;
	RETENTION_DELETION_ENABLED?: string;
	TRANSCRIPTION_DAILY_LIMIT_MINUTES?: string;
}

export type WorkerEnv = Env & {
	CLIP_QUEUE: Queue<ClipJobMessage>;
};
