import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.get('/:slug', async (req, res) => {
  const slug = decodeURIComponent(req.params.slug);

  // Read from query params
  const skip = parseInt(req.query.skip as string) || 0;
  const take = parseInt(req.query.take as string) || 10;

  const productQuery = `
    query ($slug: String!) {
      products(where: { slug: { equals: $slug } }) {
        id
        category { id }
      }
    }
  `;

  const relatedQuery = `
    query ($categoryId: ID!, $currentId: ID!, $skip: Int!, $take: Int!) {
      products(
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
    const productRes = await graphqlRequest(productQuery, { slug });
    const product = productRes.products?.[0];

    if (!product) return res.status(404).json({ error: 'Product not found' });

    const relatedRes = await graphqlRequest(relatedQuery, {
      categoryId: product.category.id,
      currentId: product.id,
      skip,
      take,
    });

    res.json({ related: relatedRes.products || [] });
  } catch (err) {
    console.error('Error fetching related products:', err);
    res.status(500).json({ error: 'Server error fetching related products' });
  }
});

export default router;
