
import * as paypal from '@paypal/checkout-server-sdk';

let environment: paypal.core.SandboxEnvironment | paypal.core.LiveEnvironment;
let paypalClientInstance: paypal.core.PayPalHttpClient;

function initializePaypal() {
  const clientId = process.env['PAYPAL_CLIENT_ID'];
  const clientSecret = process.env['PAYPAL_CLIENT_SECRET'];
  const paypalEnvironment = process.env.PAYPAL_ENVIRONMENT === 'live' ? 'live' : 'sandbox';


  if (!clientId || !clientSecret) {
    console.error("[PayPal] PayPal client ID or secret not found in environment variables. Ensure PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are set.");
    throw new Error("PayPal client ID and secret must be set in the environment variables.");
  }

  environment = paypalEnvironment === 'live' ?
    new paypal.core.LiveEnvironment(clientId, clientSecret) :
    new paypal.core.SandboxEnvironment(clientId, clientSecret);
  
  paypalClientInstance = new paypal.core.PayPalHttpClient(environment);
  console.log(`[PayPal] Initialized. Environment: ${paypalEnvironment}`);
}

// Ensure Paypal is initialized only once
if (!paypalClientInstance) {
    try {
        initializePaypal();
    } catch (error) {
        console.error("[PayPal] Failed to initialize PayPal:", error);
    }
}

/**
 * Returns PayPal HTTP client instance with environment that has access credentials.
 * Use this instance to invoke PayPal APIs, subscriptions.
 */
export function getPayPalClient() {
    if (!paypalClientInstance) {
        console.error("[PayPal] PayPal client instance not initialized. Cannot execute request.");
        throw new Error("Paypal is not initialized. Check server logs for initialization errors.");
    }
    return paypalClientInstance;
}

/**
 * Represents a transaction response from PayPal (example structure).
 * Adjust based on the actual 'create order' API response, typically includes an approval URL.
 */
export interface PayPalTransactionResponse {
  /**
   * The ID of the PayPal order created.
   */
  id: string; // PayPal order ID
  /**
   * The status of the order (e.g., CREATED).
   */
  status: string;
  /**
   * Links related to the order, including the crucial 'approve' link for redirection.
   */
  links: Array<{
    href: string;
    rel: 'approve' | 'self' | string; // 'approve' is the important one
    method: 'GET' | 'POST' | string;
  }>;
}

/**
 * Initiates an order with PayPal.
 * This function should be called from your backend/serverless function, NOT directly from the client.
 *
 * @param amount The amount to be charged.
 * @param currency The currency (should be USD).
 * @param internalOrderId Your internal reference (e.g., campaign ID).
 * @returns A promise that resolves to a PayPalTransactionResponse containing the approval URL.
 */
export async function initiatePayPalTransaction(
  amount: number,
  currency: string,
  internalOrderId: string // Pass your unique order/campaign ID
): Promise<PayPalTransactionResponse> {
    if (!paypalClientInstance) {
      console.error("[PayPal] PayPal client not initialized. Transaction cannot proceed.");
      throw new Error("Paypal is not initialized. Check server logs for initialization errors.");
    }

    if (currency !== 'USD') {
        console.warn(`[PayPal] Received currency ${currency}, but PayPal integration is configured for USD.`);
        throw new Error("PayPal only supports USD for this configuration.");
    }

  const request = new paypal.orders.OrdersCreateRequest();
  request.prefer('return=representation');
  request.requestBody({
    "intent": "CAPTURE",
    "purchase_units": [{
      "amount": {
        "currency_code": currency,
        "value": amount.toFixed(2), // Ensure amount is a string with 2 decimal places for PayPal
      },
      "reference_id": internalOrderId, // Your internal ID
       "description": `Payment for campaign ${internalOrderId}` // Optional: add a description
    }],
    // Example: Add application context with return and cancel URLs
    // "application_context": {
    //     "return_url": "https://yourdomain.com/paypal/success", // Replace with your actual success URL
    //     "cancel_url": "https://yourdomain.com/paypal/cancel"  // Replace with your actual cancel URL
    // }
  });

  try {
    console.log(`[PayPal] Initiating order for Order ID (internal): ${internalOrderId}, Amount: ${amount} ${currency}`);
    const response = await getPayPalClient().execute(request);
    const order = response.result as PayPalTransactionResponse; // Cast to your defined type

    if (!order || !order.id) {
      console.error("[PayPal] PayPal order creation failed to return a valid order object or ID.");
      throw new Error("PayPal order creation failed (no order ID returned).");
    }
    console.log("[PayPal] Order created successfully. Order ID:", order.id, "Status:", order.status);

    return {
      id: order.id,
      status: order.status,
      links: order.links || [],
    };

  } catch (err:any) {
    console.error("[PayPal] Error creating PayPal order:", err.message, err.statusCode, err.result);
    // Try to extract more specific PayPal error details if available
    let errorMessage = "Failed to create PayPal order.";
    if (err.result && err.result.details && err.result.details.length > 0) {
        errorMessage += ` Details: ${err.result.details.map((d: any) => d.issue).join(', ')}`;
    } else if (err.message) {
        errorMessage = err.message;
    }
    throw new Error(errorMessage);
  }
}
