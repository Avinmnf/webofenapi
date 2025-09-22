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
    // بررسی وجود کاربر با شماره تلفن
    const checkUser = await graphqlRequest(`
      query ($phone: String!) {
        users(where: { phone: { equals: $phone } }) {
          id
        }
      }
    `, { phone });

    if (checkUser?.users?.length) {
      return res.status(400).json({ message: 'این شماره تلفن قبلاً در سامانه ثبت شده است' });
    }

    // ایجاد کاربر جدید با نقش پیش‌فرض client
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
        email: email || `${phone}@guest.com`, // اگر ایمیل داده نشده باشه، ایمیل فرضی بساز
        password,
        phone,
        role: { connect: { name: 'client' } }
      }
    });

    res.status(201).json({ user: response.createUser, message: 'User created successfully' });

  } catch (error: any) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Server error during signup' });
  }
});

export default router;
