// routes/userorders.ts
import express from "express";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  const token = req.cookies.token;

  // If not logged in, just return empty orders
  if (!token) {
    return res.json({ orders: [] });
  }

  let userId: string;
  try {
    const decoded = jwt.verify(token, process.env.AUTH_SECRET!) as {
      userId: string;
    };
    userId = decoded.userId;
  } catch {
    // Invalid token? treat as not logged in
    return res.json({ orders: [] });
  }

  try {
    const query = `
  query ($userId: ID!) {
    orders(where: { user: { id: { equals: $userId } } }) {
      id
      customerName
      totalPrice
      status
      createdAt
      items {
        id
        quantity
        originalPrice
        finalPrice
        variant {
          id
          product {
          slug
            id
            title
            inputFields {
              id
              label
              placeholder
              fieldType
              required
            }
          }
          attributeValues {
            value
            attribute { name }
          }
        }
        inputValues {
          id
          value
          field {
            id
            label
            placeholder
            fieldType
            required
          }
        }
      }
    }
  }
`;

    const data = await graphqlRequest(query, { userId });
    res.json({ orders: data.orders || [] });
  } catch (err) {
    console.error("Failed to fetch orders:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
