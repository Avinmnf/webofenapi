// src/routes/orderinput.ts
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

/**
 * GET: Fetch input fields + existing values for an order item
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

    if (!orderItem)
      return res.status(404).json({ error: "OrderItem not found" });

    const variant = orderItem.variant;
    const product = variant?.product;

    // Use empty array if variant or product is missing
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
 * Body: { orderItemId: string, inputValues: { inputValueId: string | null, fieldId: string, value: string }[] }
 */
router.post("/", async (req, res) => {
  const { orderItemId, inputValues } = req.body;

  if (!orderItemId || !Array.isArray(inputValues))
    return res.status(400).json({ error: "Invalid request" });

  try {
    // Fetch order item to verify it exists and has a variant/product
    const checkQuery = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          variant { id product { id } }
        }
      }
    `;
    const checkData = await graphqlRequest(checkQuery, { orderItemId });
    const orderItem = checkData.orderItem;
    if (!orderItem)
      return res.status(404).json({ error: "OrderItem not found" });

    // Loop through inputValues and update/create
    for (const input of inputValues) {
      // Ensure we have either inputValueId or fieldId
      if (!input.inputValueId && !input.fieldId) continue; // skip invalid input

      if (input.inputValueId) {
        // Update existing value
        const mutation = `
          mutation ($id: ID!, $value: String!) {
            updateOrderItemInputValue(
              where: { id: $id },
              data: { value: $value }
            ) {
              id
            }
          }
        `;
        await graphqlRequest(mutation, {
          id: input.inputValueId,
          value: input.value,
        });
      } else {
        // Create new value
        const mutation = `
          mutation ($data: OrderItemInputValueCreateInput!) {
            createOrderItemInputValue(data: $data) {
              id
            }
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
// After creating/updating all inputValues
const updateStatusMutation = `
  mutation ($id: ID!, $status: String!) {
    updateOrderItem(
      where: { id: $id },
      data: { status: $status }
    ) {
      id
      status
    }
  }
`;

const updatedOrderItem = await graphqlRequest(updateStatusMutation, {
  id: orderItemId,
  status: "submitted", // mark as submitted for admin
});
console.log("updatedOrderItem", updatedOrderItem);

return res.json({ success: true, orderItem: updatedOrderItem.updateOrderItem });
    
  } catch (err: any) {
    console.error("Error saving order input values:", err);
    return res.status(500).json({ error: "Failed to save input values" });
  }
  
});

export default router;
