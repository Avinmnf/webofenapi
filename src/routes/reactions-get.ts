// /api/proxy/reactions/[module]/[targetId].ts
import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/:module/:targetId", async (req: Request, res: Response) => {
  const { module, targetId } = req.params;
  const { guestId } = req.query;

  if (!module || !targetId) {
    return res.status(400).json({ error: "module and targetId are required" });
  }

  if (!["post", "product"].includes(module)) {
    return res.status(400).json({ error: "Invalid module type" });
  }

  try {
    // 1️⃣ Fetch all reactions for this module + target
    const query = `
      query GetReactions($targetId: ID!) {
        reactions(where: { ${module}: { id: { equals: $targetId } } }) {
          id
          guestId
          reactionType {
            id
            name
          }
        }
      }
    `;

    const data = await graphqlRequest(query, { targetId });
    const reactions = data.reactions || [];

    console.log("Fetched reactions:", reactions);

    // 2️⃣ Count reactions grouped by reactionType name
    const counts: Record<string, number> = {};
    let userReaction: string | null = null;

    reactions.forEach((r: { guestId: string; reactionType?: { name?: string } }) => {
      const reactionName = r.reactionType?.name?.toLowerCase();
      
      if (reactionName) {
        counts[reactionName] = (counts[reactionName] || 0) + 1;
      }

      // Check if current user has reacted (using the guestId from query params)
      if (guestId && r.guestId === guestId) {
        userReaction = reactionName || null;
      }
    });

    console.log("Calculated counts:", counts);
    console.log("User reaction:", userReaction);

    // 3️⃣ Return formatted data
    res.json({
      success: true,
      module,
      targetId,
      total: reactions.length,
      counts,
      userReaction,
    });
  } catch (error: any) {
    console.error("Error fetching reactions:", error);
    res.status(500).json({ success: false, error: "Failed to fetch reactions" });
  }
});

export default router;