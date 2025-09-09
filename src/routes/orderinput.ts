// src/routes/orderinput.ts

import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

/**
 * GET: Fetch input fields for an order item
 * Example: /orderinput?orderItemId=xyz
 */
router.get("/", async (req, res) => {
  const { orderItemId } = req.query as { orderItemId: string };
  if (!orderItemId)
    return res.status(400).json({ error: "Missing orderItemId" });

  try {
    const query = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          product {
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
      }
    `;
    const data = await graphqlRequest(query, { orderItemId });
    if (!data.orderItem)
      return res.status(404).json({ error: "OrderItem not found" });
    return res.json({ inputFields: data.orderItem.product.inputFields });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch fields" });
  }
});

/**
 * POST: Submit input values for an order item
 * Body: { orderItemId: string, inputValues: { productInputFieldId: string, value: string }[] }
 */
router.post("/", async (req, res) => {
  const { orderItemId, inputValues } = req.body;
  if (!orderItemId || !Array.isArray(inputValues)) {
    return res.status(400).json({ error: "Invalid request" });
  }

  try {
    for (const input of inputValues) {
      const mutation = `
        mutation ($data: OrderItemInputValueCreateInput!) {
          createOrderItemInputValue(data: $data) { id }
        }
      `;
      await graphqlRequest(mutation, {
        data: {
          orderItem: { connect: { id: orderItemId } },
          value: input.value,
          // optional: store field ID if you add the relationship
          productInputField: input.productInputFieldId
            ? { connect: { id: input.productInputFieldId } }
            : undefined,
        },
      });
    }

    return res.json({ success: true });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: "Failed to save input values" });
  }
});

export default router;
