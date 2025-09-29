// routes/proxy/zarinpal.ts
import { Router, Request, Response } from "express";

const router = Router();

const ZARINPAL_API_BASE =
  process.env.ZARINPAL_SANDBOX === "true"
    ? "https://sandbox.zarinpal.com/pg/v4/payment"
    : "https://api.zarinpal.com/pg/v4/payment";

const MERCHANT_ID = process.env.ZARINPAL_MERCHANT_ID as string;
const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL as string;
const FRONTEND_URL = process.env.NEXT_PUBLIC_WEBOFEN || "http://localhost:3002";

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

    return res
      .status(400)
      .json({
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
      console.error("❌ Payment verification failed: missing parameters or Status not OK");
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

    console.log("✅ Order found - current status:", currentStatus, "totalPrice:", totalPrice);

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
      console.log("📊 GraphQL update response:", JSON.stringify(updateJson, null, 2));

      let orderUpdateSucceeded = false;
      
      if (updateJson.errors) {
        console.error("❌ GraphQL update order errors:", updateJson.errors);

        // Try alternative: update only status without transactionId
        if (updateJson.errors.some((error: any) => error.message?.includes("transactionId"))) {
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
            console.log("✅ Order status updated successfully (without transactionId)");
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
        ...(!orderUpdateSucceeded && { orderUpdate: "failed" })
      });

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