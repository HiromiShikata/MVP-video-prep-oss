import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";

export interface Env {
	DB: D1Database;
	MEDIA: R2Bucket;
	AI: Ai;
}

export type WorkerEnv = Env & {
	CLIP_QUEUE: Queue<ClipJobMessage>;
};
