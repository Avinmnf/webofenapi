import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const { slug } = req.query;
    console.log("GET /get-pages-views called");
    console.log("Query params:", req.query);

    const query = `
      query GetPageViews($where: PageViewWhereInput) {
        pageViews(where: $where, orderBy: { viewedAt: desc }) {
          id
          url
          title
          viewedAt
        }
      }
    `;

    let variables;
    if (slug) {
      variables = { where: { url: { equals: `/articles/${slug}` } } };
    } else {
      variables = { where: {} };
    }

    console.log("GraphQL query:", query);
    console.log("Variables:", variables);

    const data = await graphqlRequest(query, variables);

    console.log("GraphQL response:", data);

    if (!data || !data.pageViews) {
      console.error("No pageViews returned from GraphQL");
      return res.status(500).json({ error: "No pageViews returned" });
    }

    res.json(data.pageViews);
  } catch (err) {
    console.error("Error fetching page views:", err);
    res.status(500).json({ error: "Failed to fetch page views" });
  }
});

export default router;
