// api/src/routes/related-posts.ts
import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/:slug", async (req, res) => {
  const slug = decodeURIComponent(req.params.slug);
  const take = parseInt(req.query.take as string) || 5;
  const skip = parseInt(req.query.skip as string) || 0;

  try {
    // Step 1: Get the current post and its tags
    const postQuery = `
      query ($slug: String!) {
        post(where: { slug: $slug }) {
          id
          title
          slug
          tags {
            id
            name
          }
        }
      }
    `;
    const postData = await graphqlRequest(postQuery, { slug });
    const post = postData.post;

    if (!post) {
      return res.status(404).json({ related: [], error: "Post not found" });
    }

    const tagIds = post.tags.map((tag: any) => tag.id);
    if (!tagIds.length) {
      return res.json({ related: [] });
    }

    // Step 2: Get related posts - FIXED QUERY
    const relatedPostsQuery = `
      query ($tagIds: [ID!], $excludeId: ID!, $take: Int!, $skip: Int!) {
        posts(
          where: {
            AND: [
              { id: { not: { equals: $excludeId } } },
              { tags: { some: { id: { in: $tagIds } } } }
            ]
          },
          orderBy: [{ publishDate: desc }],
          take: $take,
          skip: $skip
        ) {
          id
          title
          slug
          imageUrl
          description
          publishDate
        }
      }
    `;

    const relatedData = await graphqlRequest(relatedPostsQuery, {
      tagIds,
      excludeId: post.id,
      take,
      skip,
    });

    return res.json({ 
      related: relatedData.posts || [],
      currentPost: {
        id: post.id,
        title: post.title,
        tags: post.tags
      }
    });
  } catch (error) {
    console.error("Error fetching related posts:", error);
    return res.status(500).json({ 
      related: [], 
      error: "Internal server error" 
    });
  }
});

export default router;