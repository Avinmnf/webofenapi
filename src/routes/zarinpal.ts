// routes/proxy/zarinpal.ts
import { Router, Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";
import { sendSms } from "../../lib/orderSms";
import { sendPaymentSuccessSmsToUser } from "./sendPaymentSuccessSms";

const router = Router();

const ZARINPAL_API_BASE =
  process.env.ZARINPAL_SANDBOX === "true"
    ? "https://sandbox.zarinpal.com/pg/v4/payment"
    : "https://api.zarinpal.com/pg/v4/payment";

const MERCHANT_ID = process.env.ZARINPAL_MERCHANT_ID as string;
const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL as string;
const FRONTEND_URL = process.env.NEXT_PUBLIC_WEBOFEN || "http://localhost:3002";
function formatPhoneNumber(phone: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, ""); // remove non-digits
  if (digits.startsWith("989") && digits.length === 12) return digits;
  if (digits.startsWith("09") && digits.length === 11)
    return "98" + digits.slice(1);
  if (digits.startsWith("9") && digits.length === 10) return "98" + digits;
  return null;
}

async function sendOrderCreatedSmsToAdmins({
  orderId,
  customerName,
  totalPrice,
}: {
  orderId: string;
  customerName: string;
  totalPrice: number;
}) {
  try {
    const smsEventQuery = `
      query {
        smsEvents(where: { 
          value: { equals: "new_order" }, 
          isActive: { equals: true } 
        }) {
          id
          patternCode
          variables
          roles { id name users { id name phone } }
        }
      }
    `;
    const smsEventRes = await graphqlRequest(smsEventQuery, {});
    const smsEvent = smsEventRes.smsEvents?.[0];

    if (!smsEvent) {
      console.warn("[SMS] No active 'new_order' SMS event found");
      return;
    }

    const adminPhonesSet = new Set<string>();
    for (const role of smsEvent.roles) {
      for (const user of role.users) {
        const formatted = formatPhoneNumber(user.phone);
        if (formatted) adminPhonesSet.add(formatted);
      }
    }
    const adminPhones = Array.from(adminPhonesSet);

    if (adminPhones.length === 0) {
      console.warn("[SMS] No valid admin phone numbers found");
      return;
    }

    const smsVars: Record<string, any> = {};

    // Fill all required variables for this pattern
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
          smsVars[varName] = ""; // fallback empty string
      }
    }

    const smsResults = await sendSms({
      phones: adminPhones,
      patternCode: smsEvent.patternCode,
      variables: smsVars,
    });

    if (!smsResults) return;

    for (const phone of adminPhones) {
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
            eventType: "order_admin",
            statusValue: smsResults[phone]?.includes("Sent")
              ? "sent"
              : "failed",
            message: `Order created SMS sent to ${phone}: ${smsResults[phone]}`,
          },
        }
      );
    }

    console.log(`[SMS] Order-created SMS sent to ${adminPhones.length} admins`);
  } catch (err) {
    console.error("Error sending order-created SMS to admins:", err);
  }
}
// 🔵 Request payment (unchanged)
router.post("/request", async (req: Request, res: Response) => {
  try {
    const { orderId } = req.body;
    if (!orderId) {
      return res
        .status(400)
        .json({ success: false, message: "Missing orderId" });
    }

    // Fetch order totalPrice
    const orderQuery = `
      query ($id: ID!) {
        order(where: { id: $id }) { id totalPrice }
      }
    `;
    const orderRes = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: orderQuery, variables: { id: orderId } }),
    });
    const orderData = await orderRes.json();
    const totalPrice = orderData.data?.order?.totalPrice;

    if (!totalPrice || totalPrice <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid order totalPrice" });
    }

    const callbackUrl = `${FRONTEND_URL}/api/proxy/zarinpal/verify?orderId=${orderId}`;
    const paymentRes = await fetch(`${ZARINPAL_API_BASE}/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_id: MERCHANT_ID,
        amount: totalPrice,
        callback_url: callbackUrl,
        description: `پرداخت سفارش ${orderId}`,
        metadata: { orderId },
      }),
    });

    const data = await paymentRes.json();

    if (data.data?.code === 100) {
      const startPayUrl =
        process.env.ZARINPAL_SANDBOX === "true"
          ? `https://sandbox.zarinpal.com/pg/StartPay/${data.data.authority}`
          : `https://www.zarinpal.com/pg/StartPay/${data.data.authority}`;

      return res.json({
        success: true,
        authority: data.data.authority,
        startPay: startPayUrl,
      });
    }

    return res.status(400).json({
      success: false,
      message: data.errors || "Payment request failed",
    });
  } catch (err) {
    console.error("Zarinpal request error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

// 🟢 Verify payment - MODIFIED FOR SUCCESS PAGE
router.get("/verify", async (req: Request, res: Response) => {
  try {
    const Authority = req.query.Authority as string;
    const Status = req.query.Status as string;
    const orderId = req.query.orderId as string;

    console.log("🔍 Verification started:", { Authority, Status, orderId });

    if (!Authority || !Status || !orderId || Status !== "OK") {
      console.error(
        "❌ Payment verification failed: missing parameters or Status not OK"
      );
      return res.redirect(`${FRONTEND_URL}/payment-fail`);
    }

    // Fetch order totalPrice
    const orderQuery = `
      query ($id: ID!) {
        order(where: { id: $id }) { 
          id 
          totalPrice 
          status 
          transactionId
          customerName
          customerPhone
        }
      }
    `;

    const orderRes = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: orderQuery, variables: { id: orderId } }),
    });

    const orderData = await orderRes.json();
    console.log("📦 Current order data:", orderData);

    const totalPrice = orderData.data?.order?.totalPrice;
    const currentStatus = orderData.data?.order?.status;

    if (!totalPrice) {
      console.error("❌ Order not found or invalid totalPrice for", orderId);
      return res.redirect(`${FRONTEND_URL}/payment/fail`);
    }

    console.log(
      "✅ Order found - current status:",
      currentStatus,
      "totalPrice:",
      totalPrice
    );

    // Verify with Zarinpal
    const verifyRes = await fetch(`${ZARINPAL_API_BASE}/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_id: MERCHANT_ID,
        amount: totalPrice,
        authority: Authority,
      }),
    });

    const verifyData = await verifyRes.json();
    console.log("💰 Zarinpal verify response:", verifyData);

    const code = verifyData.data?.code;
    const ref_id = verifyData.data?.ref_id;

    if (code === 100 || code === 101) {
      console.log("🎯 Payment verified successfully, updating order...");

      // Update order status to "pending" and set transactionId
      const updateMutation = `
        mutation UpdateOrder($id: ID!, $data: OrderUpdateInput!) {
          updateOrder(where: { id: $id }, data: $data) { 
            id 
            status 
            transactionId 
          }
        }
      `;

      const updateVariables = {
        id: orderId,
        data: {
          status: "pending",
          transactionId: String(ref_id || ""),
        },
      };

      console.log("🔄 Attempting to update order with:", updateVariables);

      const updateRes = await fetch(GRAPHQL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: updateMutation,
          variables: updateVariables,
        }),
      });

      const updateJson = await updateRes.json();
      console.log(
        "📊 GraphQL update response:",
        JSON.stringify(updateJson, null, 2)
      );

      let orderUpdateSucceeded = false;

      if (updateJson.errors) {
        console.error("❌ GraphQL update order errors:", updateJson.errors);

        // Try alternative: update only status without transactionId
        if (
          updateJson.errors.some((error: any) =>
            error.message?.includes("transactionId")
          )
        ) {
          console.log("🔄 Trying alternative update without transactionId...");

          const altUpdateMutation = `
            mutation UpdateOrderStatus($id: ID!, $status: String!) {
              updateOrder(where: { id: $id }, data: { status: $status }) { 
                id 
                status 
              }
            }
          `;

          const altUpdateRes = await fetch(GRAPHQL_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: altUpdateMutation,
              variables: {
                id: orderId,
                status: "pending",
              },
            }),
          });

          const altUpdateJson = await altUpdateRes.json();
          console.log("📊 Alternative update response:", altUpdateJson);

          if (!altUpdateJson.errors) {
            orderUpdateSucceeded = true;
            console.log(
              "✅ Order status updated successfully (without transactionId)"
            );
          }
        }
      } else {
        orderUpdateSucceeded = true;
        console.log("✅ Order updated successfully with transactionId");
      }

      // 🎯 REDIRECT TO SUCCESS PAGE WITH PARAMETERS
      const successParams = new URLSearchParams({
        paymentSuccess: "true",
        ...(ref_id && { ref_id: String(ref_id) }),
        ...(!orderUpdateSucceeded && { orderUpdate: "failed" }),
      });
      const customerName = orderData.data?.order?.customerName || "مشتری";

      await sendOrderCreatedSmsToAdmins({
        orderId,
        customerName,
        totalPrice,
      });

      // After fetching orderData from GraphQL
      const order = orderData.data?.order;

      if (!order) {
        console.error("❌ Order not found for payment success SMS");
      } else {
        // Send user payment_success SMS
        await sendPaymentSuccessSmsToUser({
          orderId: order.id,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          totalPrice: order.totalPrice,
        });
      }

      const successUrl = `${FRONTEND_URL}/payment/success?${successParams.toString()}`;
      console.log("📍 Redirecting to success page:", successUrl);

      return res.redirect(302, successUrl);
    }

    console.error("❌ Payment verification failed with code:", code);
    return res.redirect(`${FRONTEND_URL}/payment/fail`);
  } catch (err) {
    console.error("💥 Zarinpal verify error:", err);
    return res.redirect(`${FRONTEND_URL}/payment/fail`);
  }
});

export default router;
