import fetch from "node-fetch";
import { graphqlRequest } from "../../lib/graphqlClient";

function formatPhoneNumber(phone: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("989") && digits.length === 12) return digits;
  if (digits.startsWith("09") && digits.length === 11)
    return "98" + digits.slice(1);
  if (digits.startsWith("9") && digits.length === 10) return "98" + digits;
  return null;
}

interface SendPaymentSuccessSmsParams {
  orderId: string;
  customerName: string;
  customerPhone: string;
  totalPrice: number;
}

export async function sendPaymentSuccessSmsToUser({
  orderId,
  customerName,
  customerPhone,
  totalPrice,
}: SendPaymentSuccessSmsParams) {
  try {
    console.log("[USER SMS] Starting payment_success SMS for", customerPhone);

    const smsEventQuery = `
      query {
        smsEvents(where: { value: { equals: "payment_success" }, isActive: { equals: true } }) {
          id
          patternCode
          variables
        }
      }
    `;

    const smsEventRes = await graphqlRequest(smsEventQuery, {});
    const smsEvent = smsEventRes.smsEvents?.[0];
    if (!smsEvent) {
      console.warn("[USER SMS] ⚠️ No active 'payment_success' event found");
      return;
    }

    const formattedPhone = formatPhoneNumber(customerPhone);
    if (!formattedPhone) {
      console.warn("[USER SMS] ⚠️ Invalid phone number:", customerPhone);
      return;
    }

    const smsVars: Record<string, any> = {};
    for (const varName of smsEvent.variables || []) {
      switch (varName) {
        case "id":
          smsVars[varName] = orderId;
          break;
        case "customer_name":
          smsVars[varName] = customerName;
          break;
        case "total_price":
          smsVars[varName] = totalPrice;
          break;
        default:
          smsVars[varName] = "";
      }
    }

    const smsPayload = {
      op: "pattern",
      user: process.env.FARAZSMS_USER || "",
      pass: process.env.FARAZSMS_PASS || "",
      fromNum: process.env.FARAZSMS_FROM || "",
      toNum: formattedPhone,
      patternCode: smsEvent.patternCode,
      inputData: [smsVars],
    };

    const smsRes = await fetch("http://ippanel.com/api/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(smsPayload),
    });

    const smsText = await smsRes.text();
    console.log(`[USER SMS] Sent to ${formattedPhone}:`, smsText);

    // Log the SMS
    await graphqlRequest(
      `
        mutation ($data: SmsLogCreateInput!) {
          createSmsLog(data: $data) { id }
        }
      `,
      {
        data: {
          order: { connect: { id: orderId } },
          user: null,
          event: { connect: { id: smsEvent.id } },
          eventType: "payment_success",
          statusValue: smsText.includes("Sent") ? "sent" : "failed",
          message: `Payment success SMS sent to ${formattedPhone}: ${smsText}`,
        },
      }
    );

    console.log(`[USER SMS] ✅ Payment success SMS logged for ${formattedPhone}`);
  } catch (err) {
    console.error("[USER SMS] ❌ Error sending payment_success SMS:", err);
  }
}
