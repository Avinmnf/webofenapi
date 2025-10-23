import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.post("/", async (req: Request, res: Response) => {
  const { guestId, module, targetId, value } = req.body;

  if (!guestId || !module || !targetId || !value) {
    return res.status(400).json({
      success: false,
      error: "guestId, module, targetId, and value (like/dislike) are required",
    });
  }

  if (!["post", "product"].includes(module)) {
    return res.status(400).json({ success: false, error: "Invalid module type" });
  }

  try {
    // 1️⃣ Get the ReactionType for this module
    const typeQuery = `
      query ReactionTypesForModule($module: String!) {
        reactionSettings(where: { module: { equals: $module } }) {
          reactionTypes { id name type }
        }
      }
    `;

    const typeRes = await graphqlRequest(typeQuery, { module });
    const reactionTypes = typeRes.reactionSettings?.[0]?.reactionTypes || [];

    const reactionType = reactionTypes.find(
      (r: { id: string; name: string }) =>
        r.name.toLowerCase() === value.toLowerCase()
    );

    if (!reactionType) {
      return res.status(400).json({
        success: false,
        error: `ReactionType '${value}' not found for module '${module}'`,
      });
    }

    const reactionTypeId = reactionType.id;

    // 2️⃣ Check if this guest already reacted to ANY reaction type on this post
    const checkQuery = `
      query CheckReaction($guestId: String!, $targetId: ID!) {
        reactions(where: {
          guestId: { equals: $guestId },
          ${module}: { id: { equals: $targetId } }
        }) {
          id
          reactionType { id name }
        }
      }
    `;

    const checkRes = await graphqlRequest(checkQuery, {
      guestId,
      targetId,
    });

    if (checkRes.reactions?.length > 0) {
      return res.status(400).json({
        success: false,
        error: "شما قبلا به این پست واکنش داده اید.",
        existingReaction: checkRes.reactions[0],
      });
    }

    // 3️⃣ Create new reaction for guest
    const mutation = `
      mutation CreateReaction($reactionTypeId: ID!, $targetId: ID!, $guestId: String!) {
        createReaction(
          data: {
            guestId: $guestId,
            reactionType: { connect: { id: $reactionTypeId } },
            ${module}: { connect: { id: $targetId } }
          }
        ) {
          id
          guestId
          reactionType { id name type }
        }
      }
    `;

    const result = await graphqlRequest(mutation, {
      reactionTypeId,
      targetId,
      guestId,
    });

    res.json({ 
      success: true, 
      reaction: result.createReaction 
    });
  } catch (error) {
    console.error("❌ Failed to save guest reaction:", error);
    res.status(500).json({ 
      success: false, 
      error: "Failed to save reaction" 
    });
  }
});

export default router;