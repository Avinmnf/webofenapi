import { Router } from "express";
import fetch from "node-fetch";

const router = Router();

const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL || "http://localhost:3000/api/graphql";

// GET /comments?contentType=post&pageSlug=my-slug
router.get("/", async (req, res) => {
  const contentType = req.query.contentType as string;
  const pageSlug = req.query.pageSlug as string;

  if (!contentType || !pageSlug) {
    return res.status(400).json({ error: "contentType and pageSlug are required" });
  }

const query = `
  query GetApprovedComments($contentType: String!, $pageSlug: String!) {
    comments(
      where: {
        status: { equals: "approved" }
        contentType: { equals: $contentType }
        pageSlug: { equals: $pageSlug }
      }
      orderBy: { createdAt: asc }
    ) {
      id
      fullName
      subject
      body
      createdAt
      parent { id }
      children {
        id
        fullName
        subject
        body
        createdAt
        parent { id }
      }
    }
  }
`;


  try {
    const graphqlRes = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        variables: { contentType, pageSlug },
      }),
    });

    const json = await graphqlRes.json();

    if (json.errors) {
      console.error(json.errors);
      return res.status(500).json({ error: "Error fetching comments" });
    }

    res.json(json.data.comments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error fetching comments" });
  }
});

export default router;
