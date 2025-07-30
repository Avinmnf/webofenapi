import express from 'express';
import fetch from 'node-fetch';

const router = express.Router();
const GRAPHQL_URL = process.env.GRAPHQL_URL || 'http://localhost:3000/api/graphql';

router.post('/', async (req, res) => {
  const {
    fullName,
    email,
    subject,
    body,
    contentType,
    relatedId,
    parentId,
  } = req.body;

  // Validate inputs
  if (!['post', 'product'].includes(contentType)) {
    return res.status(400).json({ message: 'Invalid contentType. Must be "post" or "product".' });
  }

  if (!relatedId) {
    return res.status(400).json({ message: 'relatedId (post or product ID) is required' });
  }

  const mutation = `
    mutation CreateComment($data: CommentCreateInput!) {
      createComment(data: $data) {
        id
      }
    }
  `;

  // Build dynamic relation field
  const relationField =
    contentType === 'post'
      ? { post: { connect: { id: relatedId } } }
      : { product: { connect: { id: relatedId } } };

  const variables = {
    data: {
      fullName,
      email,
      subject,
      body,
      contentType,
      status: 'pending',
      ...(parentId ? { parent: { connect: { id: parentId } } } : {}),
      ...relationField,
    },
  };

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: mutation, variables }),
    });

    const json = await response.json();

    if (json.errors) {
      console.error('GraphQL errors:', json.errors);
      return res.status(500).json({ message: 'GraphQL Error', errors: json.errors });
    }

    res.status(200).json({ success: true, commentId: json.data.createComment.id });
  } catch (err) {
    console.error('Request failed:', err);
    res.status(500).json({ message: 'Request Failed' });
  }
});

export default router;
