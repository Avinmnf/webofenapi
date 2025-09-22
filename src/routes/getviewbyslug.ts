// src/routes/get-pages-views.ts
import express from "express";
import fetch from "node-fetch"; // If you're using Node 18+, fetch is global
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();
router.get("/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const { type = "article" } = req.query;
        if (!slug) {
            return res.status(400).json({ error: "Slug is required" });
        }

        const pageUrl = type === "product" ? `/products/${slug}` : `/articles/${slug}`;

        // Query برای گرفتن تعداد بازدیدهای یک صفحه خاص
        const gqlQuery = `
      query GetPageViewsCount($url: String!) {
        pageViewsCount(where: { url: { equals: $url } })
        pageViews(where: { url: { equals: $url } }, orderBy: { viewedAt: desc }) {
          id
          url
          title
          viewedAt
        }
      }
    `;
    const variables = {
          url: pageUrl,
      };
        const data = await graphqlRequest(gqlQuery,variables);
        
      
        const count = data.pageViewsCount || 0;
        
        // Return the count and views for the specific slug
        return res.status(200).json({
            slug,
            count
        });
    } catch (err) {
        console.error("Get Page Views API Error:", err);
    }
});

// اضافه کردن endpoint برای گرفتن همه آمارها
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

    const data = await graphqlRequest(gqlQuery);

    console.log(data);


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
        console.log("A0AA")
    }
});

export default router;