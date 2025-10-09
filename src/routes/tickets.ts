import express from "express";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";
import { sendSms } from "../../lib/orderSms";
import { sendTicketCreatedSmsToUser } from "./ticketSms";

const router = express.Router();

const getUserIdFromToken = (token: string) => {
  try {
    const decoded = jwt.verify(token, process.env.AUTH_SECRET!) as {
      userId: string;
    };
    return decoded.userId;
  } catch {
    return null;
  }
};

function formatPhoneNumber(phone: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("989") && digits.length === 12) return digits;
  if (digits.startsWith("09") && digits.length === 11)
    return "98" + digits.slice(1);
  if (digits.startsWith("9") && digits.length === 10) return "98" + digits;
  return null;
}

// Types for GraphQL response
interface SmsEventUser {
  id: string;
  name: string;
  phone: string;
}
interface SmsEventRole {
  id: string;
  name: string;
  users: SmsEventUser[];
}
interface SmsEvent {
  id: string;
  patternCode: string;
  variables: string[];
  roles: SmsEventRole[];
}

// Send ticket-created SMS to admins
export async function sendTicketCreatedSmsToAdmins({
  ticketId,
  priority,
  title,
}: {
  ticketId: string;
  priority: string;
  title: string;
}) {
  try {
    const smsEventQuery = `
      query {
        smsEvents(where: { 
          value: { equals: "new_ticket" }, 
          isActive: { equals: true } 
        }) {
          id
          patternCode
          variables
          roles { id name users { id name phone } }
        }
      }
    `;
    const smsEventRes: { smsEvents: SmsEvent[] } = await graphqlRequest(
      smsEventQuery,
      {}
    );
    const smsEvent = smsEventRes.smsEvents?.[0];
    if (!smsEvent)
      return console.warn("[SMS] No active 'new_ticket' SMS event found");

    const adminPhones: string[] = Array.from(
      new Set(
        smsEvent.roles.flatMap((role: SmsEventRole) =>
          role.users
            .map((user: SmsEventUser) => formatPhoneNumber(user.phone))
            .filter((phone): phone is string => !!phone)
        )
      )
    );

    if (adminPhones.length === 0)
      return console.warn("[SMS] No valid admin phone numbers found");
    // Map priority to Persian
    const priorityMap: Record<string, string> = {
      low: "کم",
      medium: "متوسط",
      high: "بالا",
    };
    const persianPriority = priorityMap[priority] || priority;
    // Include both title and priority in smsVars
    const smsVars: Record<string, string> = {};
    for (const varName of smsEvent.variables || []) {
      switch (varName) {
        case "priority":
          smsVars[varName] = persianPriority;
          break;
        case "title":
          smsVars[varName] = title;
          break;
        default:
          smsVars[varName] = "";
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
            ticket: { connect: { id: ticketId } },
            user: null,
            event: { connect: { id: smsEvent.id } },
            eventType: "ticket_admin",
            statusValue: smsResults[phone]?.includes("Sent")
              ? "sent"
              : "failed",
            message: `Ticket created SMS sent to ${phone}: ${smsResults[phone]}`,
          },
        }
      );
    }

    console.log(
      `[SMS] Ticket-created SMS sent to ${adminPhones.length} admins`
    );
  } catch (err) {
    console.error("Error sending ticket-created SMS to admins:", err);
  }
}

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
    if (!title || !description)
      return res
        .status(400)
        .json({ error: "Title and description are required" });
    const roleQuery = `
  query ($userId: ID!) {
    user(where: { id: $userId }) {
      role { name }
      phone
    }
  }
`;
    const roleData = await graphqlRequest(roleQuery, { userId });
    if (!["client", "vipclient"].includes(roleData.user.role?.name)) {
      return res.status(403).json({ error: "Only clients can create tickets" });
    }

    const mutation = `
      mutation CreateTicket($data: TicketCreateInput!) {
        createTicket(data: $data) {
          id
          title
          priority
        }
      }
    `;
    const variables = {
      data: {
        title,
        description,
        priority: priority || "medium",
        user: { connect: { id: userId } },
        assignedRole: assignedRoleId
          ? { connect: { id: assignedRoleId } }
          : undefined,
      },
    };
    const data = await graphqlRequest(mutation, variables);

    // Send SMS to admins
    await sendTicketCreatedSmsToAdmins({
      ticketId: data.createTicket.id,
      title: data.createTicket.title,
      priority: data.createTicket.priority,
    });
    await sendTicketCreatedSmsToUser({
      ticketId: data.createTicket.id,
      userId,
      userPhone: req.body.userPhone || roleData.user.phone,
    });
    res.status(201).json({ ticket: data.createTicket });
  } catch (err) {
    console.error("Failed to create ticket:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST create reply (no SMS)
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
          user { id name role { id name } }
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
