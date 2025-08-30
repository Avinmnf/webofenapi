// pages/api/get-page-views.ts
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const { slug } = req.query;

    const query = `
      query GetPageViews($where: PageViewWhereInput) {
        pageViews(where: $where, sort: "viewedAt_DESC") {
          id
          url
          title
          viewedAt
        }
      }
    `;

    const variables: Record<string, any> = {};

    if (slug) {
      // Assuming your PageView has a "url" field storing /posts/slug or similar
      variables.where = { url: { equals: `/posts/${slug}` } };
    }

    const data = await graphqlRequest(query, variables);

    res.json(data.pageViews);
  } catch (err) {
    console.error("Error fetching page views:", err);
    res.status(500).json({ error: "Failed to fetch page views" });
  }
});

export default router;
