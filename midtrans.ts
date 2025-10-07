
import { NextResponse } from 'next/server';
import { CoreApi } from 'midtrans-client';

// Initialize Midtrans Core API
let coreApi: CoreApi;

function initializeMidtrans() {
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
  const serverKey = process.env['MIDTRANS_SERVER_KEY'];
  const clientKey = process.env['MIDTRANS_CLIENT_KEY'];

  if (!serverKey || !clientKey) {
    console.error("Midtrans server key or client key not found in environment variables. Ensure MIDTRANS_SERVER_KEY and MIDTRANS_CLIENT_KEY are set.");
    throw new Error("Midtrans server and client keys must be set in the environment variables.");
  }

  coreApi = new CoreApi({
    isProduction: isProduction,
    serverKey: serverKey,
    clientKey: clientKey,
  });
  console.log(`[Midtrans] Initialized. Production Mode: ${isProduction}`);
}

// Ensure Midtrans is initialized only once
if (!coreApi) {
    try {
        initializeMidtrans();
    } catch (error) {
        console.error("[Midtrans] Failed to initialize Midtrans:", error);
        // Consider more graceful handling in a real application
    }
}

export interface MidtransTransactionResponse {
  token?: string;
  redirect_url?: string;
  transaction_id?: string;
  status_code?: string;
  status_message?: string;
  error_messages?: string[];
}

export async function initiateMidtransTransaction(
  amount: number,
  currency: string,
  orderId: string
): Promise<MidtransTransactionResponse> {
  if (!coreApi) {
    console.error("[Midtrans] Midtrans Core API not initialized. Transaction cannot proceed.");
    throw new Error("Midtrans is not initialized. Check server logs for initialization errors.");
  }

  if (currency !== 'IDR') {
    console.warn(`[Midtrans] Received currency ${currency}, but Midtrans integration is configured for IDR.`);
    throw new Error("Midtrans only supports IDR for this configuration.");
  }

  try {
    console.log(`[Midtrans] Initiating transaction for Order ID: ${orderId}, Amount: ${amount} ${currency}`);
    const parameter = {
      "transaction_details": {
        "order_id": orderId,
        "gross_amount": amount
      },
      "credit_card": { // Example, you might want to configure other payment methods
        "secure": true
      }
      // Add customer_details if available and required by Midtrans for better fraud detection
      // "customer_details": {
      //     "first_name": "John",
      //     "last_name": "Doe",
      //     "email": "john.doe@example.com",
      //     "phone": "081234567890"
      // }
    };

    const transaction = await coreApi.charge(parameter);
    console.log("[Midtrans] Transaction charge response:", transaction);


    if (!transaction) {
      console.error("[Midtrans] Midtrans transaction.charge call returned undefined or null.");
      throw new Error("Midtrans transaction failed to initiate (empty response).");
    }
    
    // Check for Midtrans specific error responses that might not throw an SDK error
    if (transaction.status_code && parseInt(transaction.status_code, 10) >= 400) {
        console.error(`[Midtrans] Midtrans API error. Status: ${transaction.status_code}, Message: ${transaction.status_message}`, transaction.error_messages);
        throw new Error(`Midtrans API Error (${transaction.status_code}): ${transaction.status_message}. ${transaction.error_messages ? transaction.error_messages.join(' ') : ''}`);
    }


    return {
      token: transaction.token,
      redirect_url: transaction.redirect_url, // This is often what you need for Snap.js popup
      status_code: transaction.statusCode, // Note: CoreApi may return statusCode
      status_message: transaction.statusMessage, // Note: CoreApi may return statusMessage
      transaction_id: transaction.transactionId, // Note: CoreApi may return transactionId
      error_messages: (transaction as any).error_messages || undefined // Cast if error_messages is not on the type
    };

  } catch (error: any) {
    console.error("[Midtrans] Error initiating Midtrans transaction:", error);
    // Attempt to get more specific error details from Midtrans response if available
    const midtransError = error.ApiResponse || error;
    const errorMessage = midtransError.status_message || midtransError.message || "Failed to initiate Midtrans transaction due to an unknown error.";
    const errorMessages = midtransError.error_messages || [];
    
    throw new Error(`${errorMessage} ${errorMessages.length > 0 ? `Details: ${errorMessages.join(', ')}` : ''}`.trim());
  }
}
