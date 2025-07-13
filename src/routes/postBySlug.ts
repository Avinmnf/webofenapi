import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';
const router = express.Router();

router.get('/:slug', async (req, res) => {
  const { slug } = req.params;

  if (!slug) {
    return res.status(400).json({ error: 'Slug parameter is required' });
  }

  const query = `
    query PostBySlug($slug: String!) {
      post(where: { slug: $slug }) {
        id
        title
        slug
        content
        imageUrl
        imageAlt
        description
        createdAt
        category {
          id
          title
        }
        tags {
          name
        }
      }
    }
  `;

  try {
    const data = await graphqlRequest(query, { slug });

    if (!data.post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    res.json(data.post);
  } catch (error) {
    console.error('Failed to fetch post by slug:', error);
    res.status(500).json({ error: 'Failed to fetch post' });
  }
});

export default router;
