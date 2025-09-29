import express from "express";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  const token = req.cookies.token;

  if (!token) {
    return res.json({ orders: [], role: null });
  }

  let userId: string;
  try {
    const decoded = jwt.verify(token, process.env.AUTH_SECRET!) as {
      userId: string;
    };
    userId = decoded.userId;
  } catch {
    return res.json({ orders: [], role: null });
  }

  try {
    const query = `
      query ($userId: ID!) {
        users(where: { id: { equals: $userId } }) {
          id
          name
          role {
            name
          }
          orders {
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
              status
              delayed
              deadline
              vipDeadline
              adminStatus
              completionTime
              completionReport
              startTime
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
      }
    `;

    const data = await graphqlRequest(query, { userId });
    const user = data.users?.[0];

    res.json({
      orders: user?.orders || [],
      role: user?.role?.name || null, // <-- this tells the frontend if the user is vipclient
    });
  } catch (err) {
    console.error("Failed to fetch orders:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
