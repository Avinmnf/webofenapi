// src/routes/orderinput.ts
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";
import fetch from "node-fetch";

const router = express.Router();

// 🔸 Helper function to send pending SMS using the CMS pattern
async function sendPendingSms({
  userId,
  userPhone,
  userName,
}: {
  userId?: string;
  userPhone: string;
  userName: string;
}) {
  console.log("[PENDING SMS] Preparing to send pending status SMS...");

  try {
    const persianStatusMap: Record<string, string> = {
      pending: "در انتظار تایید",
    };
    const statusPersian = persianStatusMap["pending"];

    // Fetch the SmsEvent for admin_status_change
    const smsEventQuery = `
      query {
        smsEvents(where: { value: { equals: "admin_status_change" }, isActive: { equals: true } }) {
          id
          label
          patternCode
          variables
        }
      }
    `;
    const eventRes = await fetch(`${process.env.NEXT_PUBLIC_GRAPHQL_URL}/api/graphql`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: smsEventQuery }),
    });
    const eventData = await eventRes.json();
    const event = eventData?.data?.smsEvents?.[0];

    if (!event) {
      console.warn("[PENDING SMS] ⚠️ No active SmsEvent found for admin_status_change");
      return;
    }

    // 🔹 Merge variables explicitly like CMS version
    const mergedVars: Record<string, any> = {
      name: userName,
      status: statusPersian,
    };

    // 🔹 Send SMS
    const smsPayload = {
      op: "pattern",
      user: process.env.FARAZSMS_USER || "",
      pass: process.env.FARAZSMS_PASS || "",
      fromNum: process.env.FARAZSMS_FROM || "",
      toNum: userPhone,
      patternCode: event.patternCode,
      inputData: [mergedVars],
    };

    const smsRes = await fetch("http://ippanel.com/api/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(smsPayload),
    });
    const smsText = await smsRes.text();
    console.log(`[PENDING SMS] Sent to ${userPhone}:`, smsText);

    // 🔹 Log the SMS in the database
    const logMutation = `
      mutation CreateSmsLog($data: SmsLogCreateInput!) {
        createSmsLog(data: $data) { id }
      }
    `;
    await graphqlRequest(logMutation, {
      data: {
        user: userId ? { connect: { id: userId } } : undefined,
        event: { connect: { id: event.id } },
        eventType: "admin_status_change",
        message: smsText,
        statusValue: statusPersian,
      },
    });

    console.log("[PENDING SMS] ✅ SMS sent and logged for", userPhone);
  } catch (err) {
    console.error("[PENDING SMS] ❌ Error sending pending SMS:", err);
  }
};

/**
 * GET: Fetch input fields + existing values for an order item
 */
router.get("/", async (req, res) => {
  const { orderItemId } = req.query as { orderItemId: string };
  if (!orderItemId) return res.status(400).json({ error: "Missing orderItemId" });

  try {
    const query = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          variant {
            id
            product {
              slug
              id
              title
              inputFields {
                id
                label
                fieldType
                placeholder
                required
              }
            }
          }
          inputValues {
            id
            value
            field { id }
          }
        }
      }
    `;
    const data = await graphqlRequest(query, { orderItemId });
    const orderItem = data.orderItem;
    if (!orderItem) return res.status(404).json({ error: "OrderItem not found" });

    const variant = orderItem.variant;
    const product = variant?.product;
    const productFields = product?.inputFields || [];
    const existingValues = orderItem.inputValues || [];

    const inputFields = productFields.map((f: any) => {
      const existing = existingValues.find((v: any) => v.field.id === f.id);
      return {
        ...f,
        value: existing?.value || "",
        inputValueId: existing?.id || null,
      };
    });

    return res.json({ inputFields });
  } catch (err: any) {
    console.error("Error fetching order input fields:", err);
    return res.status(500).json({ error: "Failed to fetch input fields" });
  }
});

/**
 * POST: Update or create input values for an order item
 */
router.post("/", async (req, res) => {
  const { orderItemId, inputValues } = req.body;

  if (!orderItemId || !Array.isArray(inputValues))
    return res.status(400).json({ error: "Invalid request" });

  try {
    const checkQuery = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          variant { id product { id } }
          order { id customerPhone customerName user { id } }
        }
      }
    `;
    const checkData = await graphqlRequest(checkQuery, { orderItemId });
    const orderItem = checkData.orderItem;
    if (!orderItem) return res.status(404).json({ error: "OrderItem not found" });

    // Update/create input values
    for (const input of inputValues) {
      if (!input.inputValueId && !input.fieldId) continue;
      if (input.inputValueId) {
        const mutation = `
          mutation ($id: ID!, $value: String!) {
            updateOrderItemInputValue(where: { id: $id }, data: { value: $value }) { id }
          }
        `;
        await graphqlRequest(mutation, { id: input.inputValueId, value: input.value });
      } else {
        const mutation = `
          mutation ($data: OrderItemInputValueCreateInput!) {
            createOrderItemInputValue(data: $data) { id }
          }
        `;
        await graphqlRequest(mutation, {
          data: {
            orderItem: { connect: { id: orderItemId } },
            field: { connect: { id: input.fieldId } },
            value: input.value,
          },
        });
      }
    }

    // Update status to "submitted"
    const updateStatusMutation = `
      mutation ($id: ID!, $status: String!) {
        updateOrderItem(where: { id: $id }, data: { status: $status }) { id status }
      }
    `;
    const updatedOrderItem = await graphqlRequest(updateStatusMutation, {
      id: orderItemId,
      status: "submitted",
    });

    console.log("[ORDER INPUT] ✅ OrderItem status updated:", updatedOrderItem);

    // Send pending SMS using customer's phone and name
    if (orderItem.order?.customerPhone && orderItem.order?.customerName) {
      await sendPendingSms({
        userId: orderItem.order.user?.id,
        userPhone: orderItem.order.customerPhone,
        userName: orderItem.order.customerName,
      });
    }

    return res.json({
      success: true,
      orderItem: updatedOrderItem.updateOrderItem,
    });
  } catch (err: any) {
    console.error("Error saving order input values:", err);
    return res.status(500).json({ error: "Failed to save input values" });
  }
});

export default router;
