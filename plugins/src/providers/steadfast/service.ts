import { AbstractFulfillmentProviderService } from '@medusajs/framework/utils';
import { Logger } from '@medusajs/framework/types';
import {
	CalculatedShippingOptionPrice,
	CalculateShippingOptionPriceDTO,
	CreateFulfillmentResult,
	CreateShippingOptionDTO,
	FulfillmentDTO,
	FulfillmentItemDTO,
	FulfillmentOrderDTO,
	ValidateFulfillmentDataContext,
} from '@medusajs/types';
import { SteadfastClient } from './steadfast-client';

type Options = {
	apiKey: string;
	secretKey: string;
};

type InjectedDependencies = {
	logger: Logger;
};

class SteadfastFulfillmentProviderService extends AbstractFulfillmentProviderService {
	static identifier: string = 'steadfast';
	protected client: SteadfastClient;
	protected options_: Options;
	protected logger_: Logger;

	constructor({ logger }: InjectedDependencies, options: Options) {
		super();
		this.options_ = options;
		this.logger_ = logger;

		this.client = new SteadfastClient({
			apiKey: options.apiKey,
			secretKey: options.secretKey,
		});
	}

	async getFulfillmentOptions() {
		return [
			{
				id: 'steadfast-fulfillment',
			},
			{
				id: 'steadfast-fulfillment-return',
				is_return: true,
			},
		];
	}

	async validateFulfillmentData(
		optionData: Record<string, unknown>,
		data: Record<string, unknown>,
		context: ValidateFulfillmentDataContext,
	): Promise<any> {
		return data;
	}

	async validateOption(data: Record<string, unknown>): Promise<boolean> {
		return true;
	}

	async calculatePrice(
		optionData: CalculateShippingOptionPriceDTO['optionData'],
		data: CalculateShippingOptionPriceDTO['data'],
		context: CalculateShippingOptionPriceDTO['context'],
	): Promise<CalculatedShippingOptionPrice> {
		throw new Error('This provider does not support price calculation.');
	}

	async canCalculate(data: CreateShippingOptionDTO): Promise<boolean> {
		return false;
	}

	async createFulfillment(
		data: Record<string, unknown>,
		items: Partial<Omit<FulfillmentItemDTO, 'fulfillment'>>[],
		order: Partial<FulfillmentOrderDTO> | undefined,
		fulfillment: Partial<Omit<FulfillmentDTO, 'provider_id' | 'data' | 'items'>>,
	): Promise<CreateFulfillmentResult> {
		this.logger_.info(`[Steadfast] Creating fulfillment for order ${order?.id}`);

		if (!order) {
			throw new Error('Order data is required to create fulfillment');
		}

		const shippingAddress = order.shipping_address;

		const isCod = order.metadata?.is_cod == true || order.metadata?.is_cod == 'true';

		let codAmount = 0;

		if (isCod) {
			const rawAmount = order.metadata?.cod_amount;

			if (rawAmount == null) {
				throw new Error('COD amount is missing');
			}

			codAmount = Number(rawAmount);

			if (Number.isNaN(codAmount) || codAmount <= 0) {
				throw new Error('Invalid COD amount');
			}
		}

		// parse and validate amount

		if (!shippingAddress) {
			throw new Error('Shipping address is missing');
		}

		const recipientName = `${shippingAddress.first_name} ${shippingAddress.last_name}`;
		const recipientPhone = shippingAddress.phone || '';
		const recipientAddress = [
			shippingAddress.address_1,
			shippingAddress.address_2,
			shippingAddress.city,
			shippingAddress.province,
			shippingAddress.postal_code,
		]
			.filter(Boolean)
			.join(', ');

		const invoiceId = order.display_id ? `${order.display_id}` : order.id!;

		try {
			const response = await this.client.createOrder({
				invoice: invoiceId,
				recipient_name: recipientName,
				recipient_address: recipientAddress,
				recipient_phone: recipientPhone,
				note: 'Medusa Fulfillment',
				cod_amount: codAmount,
			});

			this.logger_.info(`[Steadfast] Order created: ${JSON.stringify(response)}`);

			return {
				data: {
					consignment_id: response.consignment.consignment_id,
					tracking_code: response.consignment.tracking_code,
					status: response.consignment.status,
					invoice: response.consignment.invoice,
				},
				labels: [
					{
						tracking_number: response.consignment.tracking_code,
						tracking_url: `https://steadfast.com.bd/tracking?tracking_code=${response.consignment.tracking_code}`,
						label_url: '',
					},
				],
			};
		} catch (error: any) {
			this.logger_.error(`[Steadfast] Error creating order: ${error.message}`);
			this.logger_.error(`[Steadfast] Details: ${JSON.stringify(error)}`);
			throw error;
		}
	}

	async cancelFulfillment(data: Record<string, unknown>): Promise<any> {
		return {};
	}

	async getFulfillmentDocuments(data: Record<string, unknown>): Promise<never[]> {
		return [];
	}

	async createReturnFulfillment(fulfillment: Record<string, unknown>): Promise<CreateFulfillmentResult> {
		return {
			data: {},
			labels: [],
		};
	}

	async getReturnDocuments(data: Record<string, unknown>): Promise<never[]> {
		return [];
	}

	async getShipmentDocuments(data: Record<string, unknown>): Promise<never[]> {
		return [];
	}

	async retrieveDocuments(fulfillmentData: Record<string, unknown>, documentType: string): Promise<void> {}
}

export default SteadfastFulfillmentProviderService;
