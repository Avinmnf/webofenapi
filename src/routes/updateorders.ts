import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.post('/', async (req, res) => {
  const { id, status } = req.body;

  if (!id || !status) {
    return res.status(400).json({ error: 'Missing id or status in request body' });
  }

  try {
    const mutation = `
      mutation UpdateOrderStatus($id: ID!, $status: String!) {
        updateOrder(where: { id: $id }, data: { status: $status }) {
          id
          status
        }
      }
    `;

    const variables = { id, status };

    const result = await graphqlRequest(mutation, variables);

    if (result.errors) {
      return res.status(400).json({ error: result.errors[0].message });
    }

    res.status(200).json({ success: true, order: result.updateOrder });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

export default router;
