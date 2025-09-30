import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

/**
 * PUT: Update VIP deadline for an order item (VIP clients only)
 * Body: { orderItemId: string, deadlineDate: string }
 */
router.put("/", async (req, res) => {
  const { orderItemId, deadlineDate } = req.body;

  if (!orderItemId) {
    return res.status(400).json({ error: "Missing orderItemId" });
  }

  try {
    // First, check if the user is VIP and has access to this order item
    const checkQuery = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          adminStatus
          vipDeadline
          order {
            id
            user {
              id
              role {
                name
                id
              }
            }
          }
          variant {
            product {
              slug
            }
          }
        }
      }
    `;

    const checkData = await graphqlRequest(checkQuery, { orderItemId });
    const orderItem = checkData.orderItem;

    if (!orderItem) {
      return res.status(404).json({ error: "OrderItem not found" });
    }

    // Check if user is VIP
    if (orderItem.order.user.role.name !== "vipclient") {
      return res.status(403).json({ error: "Only VIP clients can set deadlines" });
    }

    // Check if order item is still pending (can only set deadline for pending items)
    if (orderItem.adminStatus !== "pending") {
      return res.status(400).json({ 
        error: "Cannot set deadline for order item that is already in progress or completed" 
      });
    }

    // Convert the date string to proper GraphQL DateTime format
    // For Keystone.js, we need to pass the date in ISO string format
    let vipDeadlineValue = null;
    if (deadlineDate) {
      // Ensure it's a valid date and convert to ISO string
      const date = new Date(deadlineDate);
      if (isNaN(date.getTime())) {
        return res.status(400).json({ error: "Invalid date format" });
      }
      vipDeadlineValue = date.toISOString();
    }

    // Update the VIP deadline - use DateTime type in mutation
    const mutation = `
      mutation ($id: ID!, $vipDeadline: DateTime) {
        updateOrderItem(
          where: { id: $id },
          data: { vipDeadline: $vipDeadline,
          deadline: $vipDeadline
          }
        ) {
          id
          vipDeadline
          deadline
          adminStatus
          startTime
          order {
            id
            user {
              id
              role {
                id
                name
              }
            }
          }
          variant {
            product {
              title
              slug
            }
            attributeValues {
              attribute {
                name
              }
              value
            }
          }
        }
      }
    `;

    const result = await graphqlRequest(mutation, {
      id: orderItemId,
      vipDeadline: vipDeadlineValue, // This will be null or ISO string
    });

    return res.json({ 
      success: true, 
      message: deadlineDate ? "VIP deadline updated successfully" : "VIP deadline removed successfully",
      orderItem: result.updateOrderItem 
    });

  } catch (err: any) {
    console.error("Error updating VIP deadline:", err);
    return res.status(500).json({ error: "Failed to update deadline" });
  }
});

/**
 * GET: Fetch VIP deadline information for an order item
 * Query: ?orderItemId=xyz
 */
router.get("/", async (req, res) => {
  const { orderItemId } = req.query as { orderItemId: string };

  if (!orderItemId) {
    return res.status(400).json({ error: "Missing orderItemId" });
  }

  try {
    const query = `
      query ($orderItemId: ID!) {
        orderItem(where: { id: $orderItemId }) {
          id
          vipDeadline
          deadline
          startTime
          adminStatus
          delayed
          completionTime
          order {
            id
            user {
              id
              role {
                id
                name
              }
            }
          }
          variant {
            product {
              title
              slug
            }
          }
        }
      }
    `;

    const data = await graphqlRequest(query, { orderItemId });
    const orderItem = data.orderItem;

    if (!orderItem) {
      return res.status(404).json({ error: "OrderItem not found" });
    }

    return res.json({ 
      orderItem: {
        id: orderItem.id,
        vipDeadline: orderItem.vipDeadline,
        deadline: orderItem.deadline,
        startTime: orderItem.startTime,
        adminStatus: orderItem.adminStatus,
        delayed: orderItem.delayed,
        completionTime: orderItem.completionTime,
        canSetDeadline: orderItem.order.user.role.name === "vipclient" && orderItem.adminStatus === "pending"
      }
    });

  } catch (err: any) {
    console.error("Error fetching VIP deadline info:", err);
    return res.status(500).json({ error: "Failed to fetch deadline information" });
  }
});

export default router;