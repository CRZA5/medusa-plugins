export type SteadfastBaseUrl = 'https://portal.packzy.com/api/v1';

export type DeliveryStatus =
	| 'pending'
	| 'delivered_approval_pending'
	| 'partial_delivered_approval_pending'
	| 'cancelled_approval_pending'
	| 'unknown_approval_pending'
	| 'delivered'
	| 'partial_delivered'
	| 'cancelled'
	| 'hold'
	| 'in_review'
	| 'unknown';

export interface SteadfastClientOptions {
	apiKey: string;
	secretKey: string;
	baseUrl?: string; // default: https://portal.packzy.com/api/v1
	/**
	 * Optional: inject your own fetch (useful for tests / polyfills)
	 */
	fetchFn?: typeof fetch;
	/**
	 * Optional: extra headers for every request (e.g. tracing)
	 */
	defaultHeaders?: Record<string, string>;
	/**
	 * Optional: abort/timeout control from caller. (You can pass signal per call too.)
	 */
	defaultSignal?: AbortSignal;
}

export class SteadfastApiError extends Error {
	public readonly name = 'SteadfastApiError';
	public readonly statusCode: number;
	public readonly responseText?: string;
	public readonly url: string;

	constructor(args: { message: string; statusCode: number; url: string; responseText?: string }) {
		super(args.message);
		this.statusCode = args.statusCode;
		this.url = args.url;
		this.responseText = args.responseText;
	}
}

export class SteadfastParseError extends Error {
	public readonly name = 'SteadfastParseError';
	public readonly url: string;
	public readonly responseText?: string;

	constructor(args: { message: string; url: string; responseText?: string }) {
		super(args.message);
		this.url = args.url;
		this.responseText = args.responseText;
	}
}

// ------------------------------
// DTOs
// ------------------------------

export interface CreateOrderRequest {
	invoice: string; // required unique
	recipient_name: string; // <= 100 chars
	recipient_phone: string; // 11 digits (per docs)
	recipient_address: string; // <= 250 chars
	cod_amount: number; // >= 0 (BDT)
	alternative_phone?: string; // 11 digits
	recipient_email?: string;
	note?: string;
	item_description?: string;
	total_lot?: number;
	/**
	 * 0 = home delivery, 1 = point delivery / hub pickup
	 */
	delivery_type?: 0 | 1;
}

export interface Consignment {
	consignment_id: number;
	invoice: string;
	tracking_code: string;
	recipient_name: string;
	recipient_phone: string;
	recipient_address: string;
	cod_amount: number;
	status: DeliveryStatus | string; // docs show "in_review" but could expand
	note: string | null;
	created_at: string; // ISO
	updated_at: string; // ISO
}

export interface CreateOrderResponse {
	status: number; // docs: 200
	message: string;
	consignment: Consignment;
}

// ------------------------------
// Client
// ------------------------------

type HttpMethod = 'GET' | 'POST';

type RequestOptions = {
	signal?: AbortSignal;
};

export class SteadfastClient {
	private readonly apiKey: string;
	private readonly secretKey: string;
	private readonly baseUrl: string;
	private readonly fetchFn: typeof fetch;
	private readonly defaultHeaders?: Record<string, string>;
	private readonly defaultSignal?: AbortSignal;

	constructor(opts: SteadfastClientOptions) {
		if (!opts.apiKey) throw new Error('SteadfastClient: apiKey is required');
		if (!opts.secretKey) throw new Error('SteadfastClient: secretKey is required');

		this.apiKey = opts.apiKey;
		this.secretKey = opts.secretKey;
		this.baseUrl = opts.baseUrl ?? 'https://portal.packzy.com/api/v1';
		this.fetchFn = opts.fetchFn ?? fetch;
		this.defaultHeaders = opts.defaultHeaders;
		this.defaultSignal = opts.defaultSignal;
	}

	// --------------------------
	// Orders
	// --------------------------

	/** POST /create_order */
	async createOrder(input: CreateOrderRequest, options?: RequestOptions): Promise<CreateOrderResponse> {
		return this.request<CreateOrderResponse>('POST', '/create_order', {
			body: input,
			...options,
		});
	}

	// --------------------------
	// Core request helper
	// --------------------------

	private async request<T>(
		method: HttpMethod,
		path: string,
		options?: { body?: unknown; signal?: AbortSignal },
	): Promise<T> {
		const url = this.baseUrl.replace(/\/+$/, '') + path;

		const headers: Record<string, string> = {
			'Api-Key': this.apiKey,
			'Secret-Key': this.secretKey,
			'Content-Type': 'application/json',
			...(this.defaultHeaders ?? {}),
		};

		const signal = options?.signal ?? this.defaultSignal;

		const res = await this.fetchFn(url, {
			method,
			headers,
			body: method === 'GET' ? undefined : JSON.stringify(options?.body ?? {}),
			signal,
		});

		const text = await res.text();

		if (!res.ok) {
			throw new SteadfastApiError({
				message: `Steadfast API request failed (${res.status})`,
				statusCode: res.status,
				url,
				responseText: text,
			});
		}

		// Some APIs sometimes return empty body for 204/200; guard it
		if (!text.trim()) {
			// @ts-expect-error If API returns empty body but method expects data, caller will see mismatch at runtime.
			return undefined;
		}

		try {
			return JSON.parse(text) as T;
		} catch {
			throw new SteadfastParseError({
				message: 'Failed to parse JSON from Steadfast API',
				url,
				responseText: text,
			});
		}
	}
}
