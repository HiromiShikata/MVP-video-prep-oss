export type ApiRowError = {
	lineNumber: number;
	reason: string;
};

export type ApiErrorBody = {
	error: {
		code: string;
		rows?: ReadonlyArray<ApiRowError>;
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

	constructor(
		status: number,
		code: string,
		rows: ReadonlyArray<ApiRowError> = [],
	) {
		super(`API request failed with status ${status}: ${code}`);
		this.name = "ApiError";
		this.status = status;
		this.code = code;
		this.rows = rows;
	}
}

export type ApiMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type ApiRequest = {
	method: ApiMethod;
	path: string;
	body?: unknown;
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
): { code: string; rows: ReadonlyArray<ApiRowError> } | null => {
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
	const { code, rows } = error as { code: unknown; rows?: unknown };
	if (typeof code !== "string") {
		return null;
	}
	return {
		code,
		rows: Array.isArray(rows) ? (rows as ReadonlyArray<ApiRowError>) : [],
	};
};

export const createApiClient = (options: ApiClientOptions): ApiClient => ({
	async request<T>(request: ApiRequest): Promise<T> {
		const hasBody = request.body !== undefined;
		let response: Response;
		try {
			response = await options.fetchFunction(request.path, {
				method: request.method,
				credentials: "same-origin",
				headers: hasBody
					? { Accept: "application/json", "Content-Type": "application/json" }
					: { Accept: "application/json" },
				body: hasBody ? JSON.stringify(request.body) : undefined,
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
			);
		}
		if (response.status === 204) {
			return undefined as T;
		}
		return (await response.json()) as T;
	},
});
