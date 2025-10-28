// routes/auth/signup.ts
import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();
router.post('/', async (req, res) => {
  const { name, email, password, phone } = req.body;

  if (!name || !phone || !password) {
    return res.status(400).json({ message: 'Name, phone and password are required' });
  }

  try {
    // Check if phone exists
    const checkPhone = await graphqlRequest(`
      query ($phone: String!) {
        users(where: { phone: { equals: $phone } }) {
          id
        }
      }
    `, { phone });

    if (checkPhone?.users?.length) {
      return res.status(400).json({ message: 'این شماره تلفن قبلاً در سامانه ثبت شده است' });
    }

    // Check if email exists (only if email was provided)
    if (email) {
      const checkEmail = await graphqlRequest(`
        query ($email: String!) {
          users(where: { email: { equals: $email } }) {
            id
          }
        }
      `, { email });

      if (checkEmail?.users?.length) {
        return res.status(400).json({ message: 'این ایمیل قبلاً در سامانه ثبت شده است' });
      }
    }

    // Create user
    const response = await graphqlRequest(`
      mutation ($data: UserCreateInput!) {
        createUser(data: $data) {
          id
          name
          email
          phone
        }
      }
    `, {
      data: {
        name,
        email: email || `${phone}@guest.com`,
        password,
        phone,
        role: { connect: { name: 'client' } }
      }
    });

    res.status(201).json({ user: response.createUser, message: 'User created successfully' });

  } catch (error: any) {
    console.error('Signup error:', error);

    // Handle Prisma unique constraint error just in case
    if (error?.graphQLErrors?.[0]?.extensions?.code === 'KS_PRISMA_ERROR' &&
        error.graphQLErrors[0].extensions?.prisma?.code === 'P2002') {
      const field = error.graphQLErrors[0].extensions.prisma.target?.[0];
      return res.status(400).json({ message: field === 'email' ? 'این ایمیل قبلاً در سامانه ثبت شده است' : 'این شماره تلفن قبلاً در سامانه ثبت شده است' });
    }

    res.status(500).json({ message: 'Server error during signup' });
  }
});


export default router;
