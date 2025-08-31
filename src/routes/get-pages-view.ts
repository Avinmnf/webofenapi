// src/routes/get-pages-view.ts
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const { slug } = req.query;
    const query = `
      query GetPageViews($where: PageViewWhereInput) {
        pageViews(where: $where) {
          id
          url
          title
          viewedAt
        }
      }
    `;

    const variables: Record<string, any> = {};
    if (slug) {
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
