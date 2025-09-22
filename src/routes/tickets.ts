import express from "express";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

const getUserIdFromToken = (token: string) => {
  try {
    const decoded = jwt.verify(token, process.env.AUTH_SECRET!) as { userId: string };
    return decoded.userId;
  } catch {
    return null;
  }
};

// GET tickets with replies
router.get("/", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Not authenticated" });

  const userId = getUserIdFromToken(token);
  if (!userId) return res.status(401).json({ error: "Invalid token" });

  try {
    const query = `
      query ($userId: ID!) {
        tickets(
          where: { user: { id: { equals: $userId } } }
          orderBy: { createdAt: desc }
        ) {
          id
          title
          description
          status
          priority
          assignedRole { id name }
          createdAt
          replies(orderBy: { createdAt: asc }) {
            id
            content
            createdAt
            user { id name role { id name } }
          }
        }
      }
    `;
    const data = await graphqlRequest(query, { userId });
    res.json({ tickets: data.tickets || [] });
  } catch (err) {
    console.error("Failed to fetch tickets:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST create ticket
router.post("/", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Not authenticated" });

  const userId = getUserIdFromToken(token);
  if (!userId) return res.status(401).json({ error: "Invalid token" });

  try {
    const { title, description, priority, assignedRoleId } = req.body;
    if (!title || !description) return res.status(400).json({ error: "Title and description are required" });

    const roleQuery = `
      query ($userId: ID!) {
        user(where: { id: $userId }) { role { name } }
      }
    `;
    const roleData = await graphqlRequest(roleQuery, { userId });
    if (roleData.user.role?.name !== "client") {
      return res.status(403).json({ error: "Only clients can create tickets" });
    }

    const mutation = `
      mutation CreateTicket($data: TicketCreateInput!) {
        createTicket(data: $data) {
          id
          title
          description
          status
          priority
          user { id name }
          assignedRole { id name }
          createdAt
          replies { id content createdAt user { id name } }
        }
      }
    `;
    const variables = {
      data: {
        title,
        description,
        priority: priority || "medium",
        user: { connect: { id: userId } },
        assignedRole: assignedRoleId ? { connect: { id: assignedRoleId } } : undefined,
      },
    };
    const data = await graphqlRequest(mutation, variables);
    res.status(201).json({ ticket: data.createTicket });
  } catch (err) {
    console.error("Failed to create ticket:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST create reply
router.post("/:ticketId/replies", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Not authenticated" });

  const userId = getUserIdFromToken(token);
  if (!userId) return res.status(401).json({ error: "Invalid token" });

  const { ticketId } = req.params;
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: "Content is required" });

  try {
    const mutation = `
      mutation CreateReply($data: ReplyCreateInput!) {
        createReply(data: $data) {
          id
          content
          createdAt
          user { id name role { id name} }
          ticket { id }
        }
      }
    `;
    const variables = {
      data: {
        content,
        ticket: { connect: { id: ticketId } },
        user: { connect: { id: userId } },
      },
    };
    const data = await graphqlRequest(mutation, variables);
    res.status(201).json({ reply: data.createReply });
  } catch (err) {
    console.error("Failed to create reply:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
