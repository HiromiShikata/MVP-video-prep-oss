import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import {
	type PermissionCode,
	type PermissionOperation,
	permissionCodes,
	permissionDefinitions,
	type VisibleScope,
} from "../../src/domain/entity/permission";

// The content the capture shows. It is read from a directory outside the
// repository, given as the capture's second argument; without it the capture
// uses the neutral values in neutralCaptureContent.

export type CaptureDisplayLanguage = "ja" | "en";

export type CaptureUser = {
	email: string;
	name: string;
	displayLanguage: CaptureDisplayLanguage;
	organizationName: string;
	roleName: string;
};

export type CapturePermission = {
	permissionCode: PermissionCode;
	operations: PermissionOperation[];
	visibleScope: VisibleScope;
};

export type CaptureRole = {
	name: string;
	organizationNames: string[];
	/** The permissions the role grants; none when the content omits them. */
	permissions: CapturePermission[];
};

export type CaptureRule =
	| { itemCode: "duration"; targetSeconds: number }
	| { itemCode: "subtitle_position"; position: "top" | "bottom" }
	| { itemCode: "subtitle_chars_per_line"; maxCharsPerLine: number };

export type CaptureSegment = {
	startSeconds: number;
	endSeconds: number;
	text: string;
};

export type CaptureCandidateDecision = "adopt" | "exclude" | "wait";

export type CaptureCandidate = {
	startSeconds: number;
	endSeconds: number;
	title: string;
	reason: string;
	decision: CaptureCandidateDecision;
};

export type CaptureSubtitleLine = {
	startMs: number;
	endMs: number;
	text: string;
};

export type CaptureContent = {
	tenantName: string;
	owner: {
		email: string;
		name: string;
		displayLanguage: CaptureDisplayLanguage;
	};
	organizationNames: string[];
	roles: CaptureRole[];
	users: CaptureUser[];
	invitation: CaptureUser;
	sourceMediaName: string;
	styleGuideName: string;
	rules: CaptureRule[];
	referenceClipPath: string;
	sourceVideoPath: string;
	transcript: CaptureSegment[];
	candidates: CaptureCandidate[];
	subtitles: CaptureSubtitleLine[];
	exportFormats: ("srt" | "csv")[];
};

const fail = (field: string): never => {
	throw new Error(`capture content: "${field}" is missing or invalid`);
};

const stringOf = (value: unknown, field: string): string =>
	typeof value === "string" && value.trim() !== "" ? value : fail(field);

const numberOf = (value: unknown, field: string): number =>
	typeof value === "number" && Number.isFinite(value) ? value : fail(field);

const arrayOf = <T>(
	value: unknown,
	field: string,
	read: (item: unknown, itemField: string) => T,
): T[] => {
	if (!Array.isArray(value) || value.length === 0) return fail(field);
	return value.map((item, index) => read(item, `${field}[${index}]`));
};

const recordOf = (value: unknown, field: string): Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: fail(field);

const displayLanguageOf = (
	value: unknown,
	field: string,
): CaptureDisplayLanguage =>
	value === "ja" || value === "en" ? value : fail(field);

const decisionOf = (value: unknown, field: string): CaptureCandidateDecision =>
	value === "adopt" || value === "exclude" || value === "wait"
		? value
		: fail(field);

const rangeOf = (
	record: Record<string, unknown>,
	field: string,
): { startSeconds: number; endSeconds: number } => {
	const startSeconds = numberOf(record.startSeconds, `${field}.startSeconds`);
	const endSeconds = numberOf(record.endSeconds, `${field}.endSeconds`);
	if (endSeconds <= startSeconds) return fail(`${field}.endSeconds`);
	return { startSeconds, endSeconds };
};

const segmentOf = (item: unknown, field: string): CaptureSegment => {
	const record = recordOf(item, field);
	return {
		...rangeOf(record, field),
		text: stringOf(record.text, `${field}.text`),
	};
};

const ruleOf = (item: unknown, field: string): CaptureRule => {
	const record = recordOf(item, field);
	if (record.itemCode === "duration") {
		return {
			itemCode: "duration",
			targetSeconds: numberOf(record.targetSeconds, `${field}.targetSeconds`),
		};
	}
	if (record.itemCode === "subtitle_position") {
		if (record.position !== "top" && record.position !== "bottom") {
			return fail(`${field}.position`);
		}
		return { itemCode: "subtitle_position", position: record.position };
	}
	if (record.itemCode === "subtitle_chars_per_line") {
		return {
			itemCode: "subtitle_chars_per_line",
			maxCharsPerLine: numberOf(
				record.maxCharsPerLine,
				`${field}.maxCharsPerLine`,
			),
		};
	}
	return fail(`${field}.itemCode`);
};

const permissionOf = (item: unknown, field: string): CapturePermission => {
	const record = recordOf(item, field);
	const code = stringOf(record.permissionCode, `${field}.permissionCode`);
	const permissionCode = permissionCodes.find((known) => known === code);
	if (permissionCode === undefined) return fail(`${field}.permissionCode`);
	const definition = permissionDefinitions[permissionCode];
	const operations = arrayOf(
		record.operations,
		`${field}.operations`,
		(value, valueField) => {
			const operation = stringOf(value, valueField);
			return (
				definition.operations.find((known) => known === operation) ??
				fail(valueField)
			);
		},
	);
	const scope = stringOf(record.visibleScope, `${field}.visibleScope`);
	const visibleScope = definition.visibleScopes.find(
		(known) => known === scope,
	);
	if (visibleScope === undefined) return fail(`${field}.visibleScope`);
	return { permissionCode, operations, visibleScope };
};

const permissionsOf = (value: unknown, field: string): CapturePermission[] => {
	if (value === undefined) return [];
	if (!Array.isArray(value)) return fail(field);
	return value.map((item, index) => permissionOf(item, `${field}[${index}]`));
};

/**
 * Reads content.json from the directory and checks every field the seed uses.
 * Media paths in the file are relative to the directory and become absolute.
 */
export const readCaptureContent = (directory: string): CaptureContent =>
	parseCaptureContent(
		JSON.parse(readFileSync(join(directory, "content.json"), "utf8")),
		directory,
	);

/** Checks the parsed content.json of the directory; media paths become absolute. */
export const parseCaptureContent = (
	parsed: unknown,
	directory: string,
): CaptureContent => {
	const raw = recordOf(parsed, "root");
	const owner = recordOf(raw.owner, "owner");
	const mediaPath = (value: unknown, field: string) => {
		const relative = stringOf(value, field);
		if (isAbsolute(relative) || relative.includes("..")) return fail(field);
		return join(directory, relative);
	};
	const content: CaptureContent = {
		tenantName: stringOf(raw.tenantName, "tenantName"),
		owner: {
			email: stringOf(owner.email, "owner.email"),
			name: stringOf(owner.name, "owner.name"),
			displayLanguage: displayLanguageOf(
				owner.displayLanguage,
				"owner.displayLanguage",
			),
		},
		organizationNames: arrayOf(
			raw.organizationNames,
			"organizationNames",
			stringOf,
		),
		roles: arrayOf(raw.roles, "roles", (item, field) => {
			const record = recordOf(item, field);
			return {
				name: stringOf(record.name, `${field}.name`),
				organizationNames: arrayOf(
					record.organizationNames,
					`${field}.organizationNames`,
					stringOf,
				),
				permissions: permissionsOf(record.permissions, `${field}.permissions`),
			};
		}),
		users: arrayOf(raw.users, "users", (item, field) => {
			const record = recordOf(item, field);
			return {
				email: stringOf(record.email, `${field}.email`),
				name: stringOf(record.name, `${field}.name`),
				displayLanguage: displayLanguageOf(
					record.displayLanguage,
					`${field}.displayLanguage`,
				),
				organizationName: stringOf(
					record.organizationName,
					`${field}.organizationName`,
				),
				roleName: stringOf(record.roleName, `${field}.roleName`),
			};
		}),
		invitation: (() => {
			const record = recordOf(raw.invitation, "invitation");
			return {
				email: stringOf(record.email, "invitation.email"),
				name: stringOf(record.name, "invitation.name"),
				displayLanguage: displayLanguageOf(
					record.displayLanguage,
					"invitation.displayLanguage",
				),
				organizationName: stringOf(
					record.organizationName,
					"invitation.organizationName",
				),
				roleName: stringOf(record.roleName, "invitation.roleName"),
			};
		})(),
		sourceMediaName: stringOf(raw.sourceMediaName, "sourceMediaName"),
		styleGuideName: stringOf(raw.styleGuideName, "styleGuideName"),
		rules: arrayOf(raw.rules, "rules", ruleOf),
		referenceClipPath: mediaPath(raw.referenceClip, "referenceClip"),
		sourceVideoPath: mediaPath(raw.sourceVideo, "sourceVideo"),
		transcript: arrayOf(raw.transcript, "transcript", segmentOf),
		candidates: arrayOf(raw.candidates, "candidates", (item, field) => {
			const record = recordOf(item, field);
			return {
				...rangeOf(record, field),
				title: stringOf(record.title, `${field}.title`),
				reason: stringOf(record.reason, `${field}.reason`),
				decision: decisionOf(record.decision, `${field}.decision`),
			};
		}),
		subtitles: arrayOf(raw.subtitles, "subtitles", (item, field) => {
			const record = recordOf(item, field);
			return {
				startMs: numberOf(record.startMs, `${field}.startMs`),
				endMs: numberOf(record.endMs, `${field}.endMs`),
				text: stringOf(record.text, `${field}.text`),
			};
		}),
		exportFormats: arrayOf(raw.exportFormats, "exportFormats", (item, field) =>
			item === "srt" || item === "csv" ? item : fail(field),
		),
	};
	if (content.candidates.filter((c) => c.decision === "adopt").length !== 1) {
		fail("candidates (exactly one adopt)");
	}
	return content;
};

/**
 * The answers the fake AI gives the worker, taken from the same content. The
 * worker transcribes the audio in chunks of one minute, so the transcript is
 * split into chunks, each with times relative to its own chunk, in chunk order.
 */
export const fakeAiAnswersOf = (
	content: CaptureContent,
	chunkSeconds = 60,
): string => {
	const totalSeconds = Math.max(
		...content.transcript.map((segment) => segment.endSeconds),
	);
	const chunkCount = Math.ceil(totalSeconds / chunkSeconds);
	const chunks = Array.from({ length: chunkCount }, (_, index) => {
		const from = index * chunkSeconds;
		const to = from + chunkSeconds;
		return content.transcript
			.filter(
				(segment) => segment.startSeconds >= from && segment.startSeconds < to,
			)
			.map((segment) => ({
				start: segment.startSeconds - from,
				end: Math.min(segment.endSeconds, to) - from,
				text: segment.text,
			}));
	});
	return JSON.stringify({
		chunks,
		candidates: content.candidates.map((candidate) => ({
			startSeconds: candidate.startSeconds,
			endSeconds: candidate.endSeconds,
			title: candidate.title,
			reason: candidate.reason,
		})),
	});
};
