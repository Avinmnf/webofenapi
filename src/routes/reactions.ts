import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

// POST /api/reactions
// body: { userId?, guestId?, module: "post"|"product", targetId, value }
router.post("/", async (req, res) => {
  let { userId, guestId, module, targetId, value } = req.body;

  if ((!userId && !guestId) || !module || !targetId || value == null) {
    return res.status(400).json({
      error: "userId or guestId, module, targetId, value are required",
    });
  }

  if (!["post", "product"].includes(module)) {
    return res.status(400).json({ error: "Invalid module type" });
  }

  try {
    // 1️⃣ Fetch ReactionType for this module
    const typeQuery = `
      query ReactionTypeForModule($module: String!) {
        reactionSettings(where: { module: { equals: $module } }) {
          reactionType { id name type }
        }
      }
    `;
    const typeRes = await graphqlRequest(typeQuery, { module });
    const reactionType = typeRes.reactionSettings?.[0]?.reactionType;
    if (!reactionType) return res.status(400).json({ error: "No ReactionType found" });
    const reactionTypeId = reactionType.id;

    // 2️⃣ Validate userId exists in DB
    if (userId) {
      const userCheckQuery = `
        query CheckUser($userId: ID!) {
          user(where: { id: $userId }) { id }
        }
      `;
      const userCheckRes = await graphqlRequest(userCheckQuery, { userId });
      if (!userCheckRes.user) {
        console.warn(`User ${userId} does not exist, using guestId instead`);
        userId = undefined;
        if (!guestId) {
          return res.status(400).json({ error: "Invalid userId and no guestId provided" });
        }
      }
    }

    // 3️⃣ Check for any existing reaction (strict, all reactions)
    let existingReaction: any = null;
    const checkQuery = userId
      ? `
        query CheckReaction($userId: ID!, $targetId: ID!) {
          reactions(where: {
            user: { id: { equals: $userId } },
            ${module}: { id: { equals: $targetId } }
          }) { id }
        }
      `
      : `
        query CheckReaction($guestId: String!, $targetId: ID!) {
          reactions(where: {
            guestId: { equals: $guestId },
            ${module}: { id: { equals: $targetId } }
          }) { id }
        }
      `;

    const checkRes = userId
      ? await graphqlRequest(checkQuery, { userId, targetId })
      : await graphqlRequest(checkQuery, { guestId, targetId });

    if (checkRes.reactions?.length) {
      // If any reaction exists, return error instead of creating duplicate
      return res.status(400).json({
        error: "You have already reacted to this item",
        reaction: checkRes.reactions[0],
      });
    }

    // 4️⃣ Create new reaction
    const mutation = `
      mutation CreateReaction(
        $reactionTypeId: ID!, $value: Int!, $targetId: ID!
        ${userId ? ", $userId: ID!" : ""}
        ${guestId ? ", $guestId: String!" : ""}
      ) {
        createReaction(
          data: {
            reactionType: { connect: { id: $reactionTypeId } },
            value: $value,
            ${userId ? "user: { connect: { id: $userId } }" : ""}
            ${guestId ? "guestId: $guestId" : ""}
            ${module}: { connect: { id: $targetId } }
          }
        ) {
          id user { id name } guestId reactionType { id name type } value
        }
      }
    `;

    const mutationVars: any = { reactionTypeId, value, targetId };
    if (userId) mutationVars.userId = userId;
    if (guestId) mutationVars.guestId = guestId;

    const result = await graphqlRequest(mutation, mutationVars);
    const reaction = result.createReaction;

    res.json({ success: true, reaction });
  } catch (error: any) {
    console.error("Failed to save reaction:", error);
    res.status(500).json({ error: "Failed to save reaction" });
  }
});

export default router;
