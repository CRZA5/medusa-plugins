// -----------------------------
// Create Charge
// -----------------------------

type PipraPayCreateChargeSuccessResponse = {
	status: true;
	pp_id: number;
	pp_url: string;
};

type PipraPayCreateChargeErrorResponse = {
	status: false;
	message: string;
};

export type PipraPayCreateChargeResponse = PipraPayCreateChargeSuccessResponse | PipraPayCreateChargeErrorResponse;

// -----------------------------
// Verify Payment
// -----------------------------

export type PipraPayVerifyPaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

type PipraPayVerifyPaymentSuccessResponse = {
	status: PipraPayVerifyPaymentStatus;
	pp_id: string;
	customer_name: string;
	customer_email_mobile: string;
	payment_method: string;
	amount: string;
	fee: string;
	refund_amount: string;
	total: number;
	currency: string;
	metadata: {
		invoiceid: string;
		[key: string]: unknown;
	};
	sender_number: string;
	transaction_id: string;
	date: string; // "YYYY-MM-DD HH:mm:ss"
};

type PipraPayVerifyPaymentErrorResponse = {
	status: false;
	message: string;
};

export type PipraPayVerifyPaymentResponse = PipraPayVerifyPaymentSuccessResponse | PipraPayVerifyPaymentErrorResponse;
