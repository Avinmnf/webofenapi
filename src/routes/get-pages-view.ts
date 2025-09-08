// src/routes/get-pages-views.ts
import express from "express";
import fetch from "node-fetch"; // If you're using Node 18+, fetch is global

const router = express.Router();

const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL || "http://localhost:3000/api/graphql";

router.get("/", async (req, res) => {
  try {
    const gqlQuery = `
      query GetAllPageViews {
        pageViews(orderBy: { viewedAt: desc }) {
          id
          url
          title
          viewedAt
        }
      }
    `;

    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: gqlQuery }),
    });

    const data = await response.json();

    if (data.errors) return res.status(400).json({ error: data.errors });
    if (!data.data || !data.data.pageViews)
      return res.status(500).json({ error: "No pageViews returned" });

    const pageViews = data.data.pageViews;

    // Aggregate counts per URL
    const counts: Record<string, number> = {};
    pageViews.forEach((view: { url: string }) => {
      counts[view.url] = (counts[view.url] || 0) + 1;
    });

    // Return both raw page views and counts
    return res.status(200).json({ pageViews, counts });
  } catch (err) {
    console.error("Get Page Views API Error:", err);
    return res.status(500).json({ error: "Server error", details: err });
  }
});

export default router;
