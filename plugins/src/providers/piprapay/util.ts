import { PaymentSessionStatus } from '@medusajs/framework/types';
import { PipraPayVerifyPaymentStatus } from './types';

type NonErrorPaymentSessionStatus = Exclude<PaymentSessionStatus, 'error'>;

const pipraPayStatusMap: Record<PipraPayVerifyPaymentStatus, NonErrorPaymentSessionStatus> = {
	pending: 'pending',
	completed: 'captured',
	refunded: 'canceled',
	failed: 'canceled',
};

// Overloads
export function mapPipraPayStatusToSessionStatus(status: PipraPayVerifyPaymentStatus): NonErrorPaymentSessionStatus;
export function mapPipraPayStatusToSessionStatus(status: false): 'error';
export function mapPipraPayStatusToSessionStatus(status: PipraPayVerifyPaymentStatus | false): PaymentSessionStatus;

// Implementation
export function mapPipraPayStatusToSessionStatus(status: PipraPayVerifyPaymentStatus | boolean) {
	if (typeof status === 'boolean') {
		return 'error' as const;
	}

	return pipraPayStatusMap[status];
}
export function parseDecimalAmount(value: unknown): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}

	if (typeof value !== 'string') {
		return null;
	}

	// Accepts: 10, 10.5, 0.99, 100.00
	const decimalRegex = /^\d+(\.\d+)?$/;

	if (!decimalRegex.test(value)) {
		return null;
	}

	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}
