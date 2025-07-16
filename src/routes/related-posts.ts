import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.get('/:slug', async (req, res) => {
  const slug = decodeURIComponent(req.params.slug);

  // Parse pagination params from query string
  const skip = parseInt(req.query.skip as string) || 0;
  const take = parseInt(req.query.take as string) || 10;

  const postQuery = `
    query ($slug: String!) {
      posts(where: { slug: { equals: $slug } }) {
        id
        category { id }
      }
    }
  `;

  const relatedPostsQuery = `
    query ($categoryId: ID!, $currentId: ID!, $skip: Int!, $take: Int!) {
      posts(
        where: {
          AND: [
            { category: { id: { equals: $categoryId } } },
            { id: { not: { equals: $currentId } } },
            { status: { equals: "published" } }
          ]
        }
        orderBy: { createdAt: desc }
        skip: $skip
        take: $take
      ) {
        id
        title
        slug
        imageUrl
        description
        createdAt
      }
    }
  `;

  try {
    // 1) Fetch the current post by slug to get its category & id
    const postRes = await graphqlRequest(postQuery, { slug });
    const post = postRes.posts?.[0];

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // 2) Fetch related posts in the same category except the current post
    const relatedRes = await graphqlRequest(relatedPostsQuery, {
      categoryId: post.category.id,
      currentId: post.id,
      skip,
      take,
    });

    res.json({ related: relatedRes.posts || [] });
  } catch (error) {
    console.error('Error fetching related posts:', error);
    res.status(500).json({ error: 'Server error fetching related posts' });
  }
});

export default router;
