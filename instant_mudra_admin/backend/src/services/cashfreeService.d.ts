export interface WebhookVerifyParams {
  rawBody: string | any;
  signature: string;
  timestamp: string;
}

export interface CashfreeOrderResult {
  orderId: string;
  orderAmount?: number;
  orderStatus: string;
  paymentSessionId?: string;
}

export const CashfreeService: {
  verifyWebhookSignature: (params: WebhookVerifyParams) => boolean;
  getOrderDetails: (orderId: string) => Promise<CashfreeOrderResult>;
};

export default CashfreeService;
