import { AbstractPaymentProvider, MedusaError } from '@medusajs/framework/utils';
import {
	InitiatePaymentInput,
	InitiatePaymentOutput,
	AuthorizePaymentInput,
	AuthorizePaymentOutput,
	GetPaymentStatusInput,
	GetPaymentStatusOutput,
	DeletePaymentInput,
	DeletePaymentOutput,
	RefundPaymentInput,
	RefundPaymentOutput,
	CapturePaymentInput,
	CapturePaymentOutput,
	CancelPaymentInput,
	CancelPaymentOutput,
	UpdatePaymentInput,
	UpdatePaymentOutput,
	Logger,
	WebhookActionResult,
} from '@medusajs/framework/types';
import { PipraPayCreateChargeResponse, PipraPayVerifyPaymentResponse, PipraPayVerifyPaymentStatus } from './types';
import { mapPipraPayStatusToSessionStatus, parseDecimalAmount } from './util';

type Options = {
	apiKey: string;
	baseUrl: string;
	backendUrl: string;
};

type InjectedDependencies = {
	logger: Logger;
};

export default class PipraPayProviderService extends AbstractPaymentProvider<Options> {
	static identifier = 'piprapay';
	protected logger_: Logger;
	protected options_: Options;

	constructor(container: InjectedDependencies, options: Options) {
		super(container, options);
		this.logger_ = container.logger;
		this.options_ = options;
	}

	static validateOptions(options: Record<any, any>) {
		if (!options.apiKey) {
			throw new MedusaError(MedusaError.Types.INVALID_DATA, "API key is required in the provider's options.");
		}
		if (!options.baseUrl) {
			throw new MedusaError(MedusaError.Types.INVALID_DATA, "Base URL is required in the provider's options.");
		}
		if (!options.backendUrl) {
			throw new MedusaError(MedusaError.Types.INVALID_DATA, "Backend URL is required in the provider's options.");
		}
	}

	async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
		const { amount, currency_code, context } = input;
		console.log(input);
		const { session_id } = input.data as {
			session_id?: string;
			redirect_url?: string;
			cancel_url?: string;
			email?: string;
		};

		const baseUrl = this.options_.baseUrl.replace(/\/$/, '');
		const initiateUrl = `${baseUrl}/api/create-charge`;

		const email = context?.customer?.email || input?.data?.email;
		if (!email) {
			throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, 'Email is required');
		}

		const clientRedirectUrl = input.data?.redirect_url as string | undefined;
		const clientCancelUrl = input.data?.cancel_url as string | undefined;
		if (!clientCancelUrl || !clientRedirectUrl) {
			throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, 'Redirect and cancel are required');
		}

		const payload = {
			full_name:
				context?.customer?.first_name && context?.customer?.last_name
					? `${context.customer.first_name} ${context.customer.last_name}`
					: 'Guest',
			email_mobile: email,
			amount: amount.toString(),
			metadata: {
				session_id: session_id,
			},
			redirect_url: clientRedirectUrl,
			cancel_url: clientCancelUrl,
			webhook_url: `${this.options_.backendUrl}/hooks/payment/piprapay_piprapay`,
			return_type: 'GET',
			currency: currency_code,
		};

		try {
			const response = await fetch(initiateUrl, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Accept: 'application/json',
					'mh-piprapay-api-key': this.options_.apiKey,
				},
				body: JSON.stringify(payload),
			});

			this.logger_.info(`PipraPay initiate status: ${response.status}`);

			const responseData = (await response.json()) as PipraPayCreateChargeResponse;

			if (!responseData.status) {
				this.logger_.error(
					`PipraPay initiate failed. Status: ${response.status}, Body: ${JSON.stringify(responseData)}`,
				);
				throw new MedusaError(
					MedusaError.Types.UNEXPECTED_STATE,
					responseData.message || 'Failed to initiate PipraPay payment',
				);
			}

			return {
				id: responseData.pp_id.toString(),
				data: {
					pp_id: responseData.pp_id,
					redirect_url: responseData.pp_url,
				},
			};
		} catch (error) {
			this.logger_.error(`PipraPay initiate error: ${error}`);
			throw error;
		}
	}
	private async verifyPayment(pp_id: string): Promise<PipraPayVerifyPaymentResponse> {
		const baseUrl = this.options_.baseUrl.replace(/\/$/, '');
		const verifyUrl = `${baseUrl}/api/verify-payments`;

		const response = await fetch(verifyUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: 'application/json',
				'mh-piprapay-api-key': this.options_.apiKey,
			},
			body: JSON.stringify({ pp_id }),
		});

		return (await response.json()) as PipraPayVerifyPaymentResponse;
	}

	async authorizePayment(input: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
		const pp_id = input.data?.pp_id as string | undefined;

		if (!pp_id) {
			throw new MedusaError(MedusaError.Types.INVALID_DATA, 'Missing PipraPay ID (pp_id) in payment data');
		}

		try {
			const responseData = await this.verifyPayment(pp_id);

			return {
				status: mapPipraPayStatusToSessionStatus(responseData.status),
				data: responseData,
			};
		} catch (error) {
			this.logger_.error(`PipraPay verify error: ${error}`);
			throw error;
		}
	}

	async getPaymentStatus(input: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
		const pp_id = input.data?.pp_id as string | undefined;
		if (!pp_id) {
			throw new MedusaError(MedusaError.Types.INVALID_DATA, 'Missing PipraPay ID (pp_id) in payment data');
		}

		try {
			const responseData = await this.verifyPayment(pp_id);

			return {
				status: mapPipraPayStatusToSessionStatus(responseData.status),
			};
		} catch (e) {
			return { status: 'pending' };
		}
	}

	async capturePayment(input: CapturePaymentInput): Promise<CapturePaymentOutput> {
		return {
			data: input.data,
		};
	}

	async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentOutput> {
		return {
			data: input.data,
		};
	}

	async cancelPayment(input: CancelPaymentInput): Promise<CancelPaymentOutput> {
		return {
			data: input.data,
		};
	}

	async deletePayment(input: DeletePaymentInput): Promise<DeletePaymentOutput> {
		return {
			data: input.data,
		};
	}

	async retrievePayment(input: any): Promise<any> {
		return input.data;
	}

	async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
		return {
			data: {
				...input.data,
				...input.data, // allow overriding
			},
		};
	}

	async getWebhookActionAndData(input: {
		data: Record<string, any>;
		headers: Record<string, any>;
	}): Promise<WebhookActionResult> {
		const { data: payload, headers } = input;
		const receivedApiKey =
			headers['mh-piprapay-api-key'] ||
			headers['Mh-Piprapay-Api-Key'] ||
			headers['MH-PIPRAPAY-API-KEY'] ||
			(headers['http_mh_piprapay_api_key'] as string);

		if (receivedApiKey !== this.options_.apiKey) {
			this.logger_.error(`PipraPay webhook unauthorized: Invalid API Key. Received: ${receivedApiKey}`);
			return {
				action: 'not_supported',
			};
		}

		const item = payload as Record<string, any>;
		const status = item.status as PipraPayVerifyPaymentStatus;
		const amount = parseDecimalAmount(item.amount);
		if (!item.metadata?.session_id || !amount) {
			return {
				action: 'not_supported',
			};
		}
		return {
			action: mapPipraPayStatusToSessionStatus(status),
			data: {
				session_id: item.metadata?.session_id,
				amount: amount,
			},
		};
	}
}
