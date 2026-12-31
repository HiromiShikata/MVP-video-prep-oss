export type ApiRowError = {
	rowNumber: number;
	reason: string;
};

export type ApiErrorBody = {
	error: {
		code: string;
		rows?: ReadonlyArray<ApiRowError>;
		reason?: string;
	};
};

export type ApiListResponse<T> = {
	items: ReadonlyArray<T>;
	total: number;
};

export class ApiError extends Error {
	readonly status: number;
	readonly code: string;
	readonly rows: ReadonlyArray<ApiRowError>;
	readonly reason: string | null;

	constructor(
		status: number,
		code: string,
		rows: ReadonlyArray<ApiRowError> = [],
		reason: string | null = null,
	) {
		super(`API request failed with status ${status}: ${code}`);
		this.name = "ApiError";
		this.status = status;
		this.code = code;
		this.rows = rows;
		this.reason = reason;
	}
}

export type ApiMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type ApiRequest = {
	method: ApiMethod;
	path: string;
	body?: unknown;
	/**
	 * Sent as the raw request body instead of `body`. A Blob is sent as an
	 * octet stream, and FormData keeps the multipart boundary the browser sets.
	 */
	rawBody?: Blob | FormData;
	/** Aborts the request; the promise then rejects with a network error. */
	signal?: AbortSignal;
	/**
	 * Authentication endpoints answer 401 for a wrong password or an unusable
	 * invitation. Those answers belong to the screen that sent the request, so
	 * they must not send the user back to the login screen.
	 */
	expectUnauthenticated?: boolean;
};

export type ApiClient = {
	request<T>(request: ApiRequest): Promise<T>;
};

export type ApiClientOptions = {
	fetchFunction: typeof fetch;
	onUnauthorized: () => void;
};

const parseErrorBody = (
	payload: unknown,
): {
	code: string;
	rows: ReadonlyArray<ApiRowError>;
	reason: string | null;
} | null => {
	if (
		typeof payload !== "object" ||
		payload === null ||
		!("error" in payload)
	) {
		return null;
	}
	const error = (payload as { error: unknown }).error;
	if (typeof error !== "object" || error === null || !("code" in error)) {
		return null;
	}
	const { code, rows, reason } = error as {
		code: unknown;
		rows?: unknown;
		reason?: unknown;
	};
	if (typeof code !== "string") {
		return null;
	}
	return {
		code,
		rows: Array.isArray(rows) ? (rows as ReadonlyArray<ApiRowError>) : [],
		reason: typeof reason === "string" ? reason : null,
	};
};

const requestHeaders = (request: ApiRequest): Record<string, string> => {
	if (request.rawBody instanceof Blob) {
		return {
			Accept: "application/json",
			"Content-Type": "application/octet-stream",
		};
	}
	if (request.rawBody !== undefined || request.body === undefined) {
		return { Accept: "application/json" };
	}
	return { Accept: "application/json", "Content-Type": "application/json" };
};

export const createApiClient = (options: ApiClientOptions): ApiClient => ({
	async request<T>(request: ApiRequest): Promise<T> {
		const hasBody = request.body !== undefined;
		const rawBody = request.rawBody;
		let response: Response;
		try {
			response = await options.fetchFunction(request.path, {
				method: request.method,
				credentials: "same-origin",
				headers: requestHeaders(request),
				body:
					rawBody !== undefined
						? rawBody
						: hasBody
							? JSON.stringify(request.body)
							: undefined,
				signal: request.signal,
			});
		} catch {
			throw new ApiError(0, "network_error");
		}
		if (response.status === 401 && request.expectUnauthenticated !== true) {
			options.onUnauthorized();
		}
		if (!response.ok) {
			const payload: unknown = await response.json().catch(() => null);
			const parsed = parseErrorBody(payload);
			throw new ApiError(
				response.status,
				parsed?.code ?? "unknown_error",
				parsed?.rows ?? [],
				parsed?.reason ?? null,
			);
		}
		if (response.status === 204) {
			return undefined as T;
		}
		return (await response.json()) as T;
	},
});
