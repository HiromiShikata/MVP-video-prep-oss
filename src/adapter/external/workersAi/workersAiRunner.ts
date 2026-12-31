import { fail, succeed, type DomainResult } from "../../../domain/result";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";

export type AiRunner = {
	run(model: string, input: Record<string, unknown>): Promise<unknown>;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const usageLimitCode = 3036;

export const isUsageLimitError = (error: unknown): boolean => {
	if (!isRecord(error)) {
		return false;
	}
	const message = typeof error.message === "string" ? error.message : "";
	return (
		error.status === 429 ||
		error.code === usageLimitCode ||
		message.includes(String(usageLimitCode))
	);
};

export const runWorkersAiModel = async (
	ai: AiRunner,
	model: string,
	input: Record<string, unknown>,
): Promise<DomainResult<unknown, ExternalServiceError>> => {
	try {
		return succeed(await ai.run(model, input));
	} catch (error) {
		return fail({
			reason: isUsageLimitError(error) ? "limit_reached" : "service_failed",
		});
	}
};

export const toBase64 = (bytes: Uint8Array): string => {
	let binary = "";
	const step = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += step) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + step));
	}
	return btoa(binary);
};
