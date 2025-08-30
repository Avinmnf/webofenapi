import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.post("/", async (req, res) => {
  try {
    const { postId, userId, value } = req.body;

    // ensure value is either 1 (dislike) or 5 (like)
    if (![1, 5].includes(value)) {
      return res.status(400).json({ error: "Invalid rating value" });
    }

    const mutation = `
      mutation CreatePostRating($data: RatingCreateInput!) {
        createRating(data: $data) {
          id
          value
        }
      }
    `;

    const variables = {
      data: {
        post: { connect: { id: postId } },
        user: { connect: { id: userId } },
        value,
      },
    };

    const data = await graphqlRequest(mutation, variables);
    res.json(data.createRating);
  } catch (err) {
    console.error("Error submitting post rating:", err);
    res.status(500).json({ error: "Failed to submit rating" });
  }
});

export default router;
