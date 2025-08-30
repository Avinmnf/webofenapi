// pages/api/page-views.ts (or wherever your Express routes are)
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.post("/", async (req, res) => {
  try {
    const { slug, title } = req.body;

    if (!slug) {
      return res.status(400).json({ error: "Slug is required" });
    }

    const pageUrl = `/posts/${slug}`; // match your URL pattern

    const mutation = `
      mutation CreatePageView($data: PageViewCreateInput!) {
        createPageView(data: $data) {
          id
          url
          title
          viewedAt
        }
      }
    `;

    const variables = {
      data: {
        url: pageUrl,
        title: title || "",
      },
    };

    const data = await graphqlRequest(mutation, variables);

    res.json(data.createPageView);
  } catch (err) {
    console.error("Error recording page view:", err);
    res.status(500).json({ error: "Failed to record page view" });
  }
});

export default router;
