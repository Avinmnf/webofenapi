import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

// POST /api/reactions
// body: { userId, module: "post"|"product", targetId, value }
router.post("/", async (req, res) => {
  const { userId, module, targetId, value } = req.body;

  if (!userId || !module || !targetId || value == null) {
    return res
      .status(400)
      .json({ error: "userId, module, targetId, value are required" });
  }

  try {
    // 1. Find the ReactionType dynamically for this module and value
    const typeQuery = `
      query ReactionTypeForModule($module: String!, $value: Int!) {
        reactionTypes(where: { module: { equals: $module }, value: { equals: $value } }) {
          id
        }
      }
    `;

    const typeRes = await graphqlRequest(typeQuery, { module, value });
    const reactionType = typeRes.data.reactionTypes[0];

    if (!reactionType) {
      return res.status(400).json({ error: "No ReactionType found for this value" });
    }

    const reactionTypeId = reactionType.id;

    // 2. Check if user already reacted to this item
    const checkQuery = `
      query CheckReaction($userId: ID!, $module: String!, $targetId: ID!) {
        reactions(where: {
          user: { id: $userId },
          module: { equals: $module },
          targetId: { equals: $targetId }
        }) {
          id
        }
      }
    `;
    const checkRes = await graphqlRequest(checkQuery, { userId, module, targetId });
    const existingReaction = checkRes.data.reactions[0];

    let mutation: string;
    let variables: any;

    if (existingReaction) {
      // Update existing reaction
      mutation = `
        mutation UpdateReaction($id: ID!, $reactionTypeId: ID!) {
          updateReaction(
            where: { id: $id },
            data: { reactionType: { connect: { id: $reactionTypeId } } }
          ) {
            id
            user { id name }
            module
            targetId
            reactionType { id name type svg maxStars }
          }
        }
      `;
      variables = { id: existingReaction.id, reactionTypeId };
    } else {
      // Create new reaction
      mutation = `
        mutation CreateReaction($userId: ID!, $module: String!, $targetId: ID!, $reactionTypeId: ID!) {
          createReaction(
            data: {
              user: { connect: { id: $userId } },
              module: $module,
              targetId: $targetId,
              reactionType: { connect: { id: $reactionTypeId } }
            }
          ) {
            id
            user { id name }
            module
            targetId
            reactionType { id name type svg maxStars }
          }
        }
      `;
      variables = { userId, module, targetId, reactionTypeId };
    }

    const result = await graphqlRequest(mutation, variables);
    const reaction = result.data.updateReaction || result.data.createReaction;

    res.status(200).json({ success: true, reaction });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to save reaction" });
  }
});

export default router;
