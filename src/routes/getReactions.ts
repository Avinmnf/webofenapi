import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

/**
 * GET /api/reactions?module=post&targetId=123
 */
router.get("/", async (req, res) => {
  const { module, targetId } = req.query;

  if (!module || !targetId || typeof module !== "string" || typeof targetId !== "string") {
    return res.status(400).json({ error: "module and targetId are required" });
  }

  if (!["post", "product"].includes(module)) {
    return res.status(400).json({ error: "Invalid module type" });
  }

  try {
    const query = `
      query GetReactions($targetId: ID!) {
        reactions(where: { ${module}: { id: { equals: $targetId } } }) {
          id
          value
          guestId
          user { id name }
          reactionType { id name type }
          createdAt
        }
      }
    `;

    const data = await graphqlRequest(query, { targetId });

    if (!data.reactions) {
      return res.status(200).json({ reactions: [] });
    }

    res.json({
      success: true,
      count: data.reactions.length,
      reactions: data.reactions,
    });
  } catch (error: any) {
    console.error("Failed to fetch reactions:", error);
    res.status(500).json({ error: "Failed to fetch reactions" });
  }
});

export default router;
