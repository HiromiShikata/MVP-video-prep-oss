export type RequestBody = Record<string, unknown>;

export const readRequestBody = async (
	request: Request,
): Promise<RequestBody | null> => {
	const parsed: unknown = await request.json().catch(() => null);
	return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
		? (parsed as RequestBody)
		: null;
};

export const readOptionalString = (
	body: RequestBody,
	key: string,
): string | undefined => {
	const value = body[key];
	return typeof value === "string" ? value : undefined;
};

export const readOptionalNumber = (
	body: RequestBody,
	key: string,
): number | undefined => {
	const value = body[key];
	return typeof value === "number" ? value : undefined;
};

export const readOptionalStringArray = (
	body: RequestBody,
	key: string,
): readonly string[] | undefined => {
	const value = body[key];
	return Array.isArray(value) && value.every((item) => typeof item === "string")
		? (value as string[])
		: undefined;
};
