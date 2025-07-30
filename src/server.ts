import dotenv from 'dotenv';
dotenv.config();
import cookieParser from 'cookie-parser';
import express from 'express';
import cors from 'cors';
import { apiKeyMiddleware } from '../middleware/apiKeyMiddleware';
import postsRouter from './routes/posts';
import postCategoriesRouter from './routes/categories';
import menusRouter from './routes/menus';
import slidersRouter from './routes/sliders';
import postBySlugRouter from './routes/postBySlug';
import productsRouter from './routes/products';
import productBySlugRouter from './routes/productbyslug';
import relatedProductsRouter from './routes/related-products';
import ordersRouter from './routes/orders';
import updateordersRouter from './routes/updateorders';
import getordersRouter from './routes/getorders';
import productRouter from './routes/product/product';
import productCategoriesRouter from './routes/product-category/product-category';
import attributeValueRouter from './routes/attribute-value/attributeValue';
import attributeRouter from './routes/attribute/attribute';
import signupRouter from './routes/signup';
import meRouter from './routes/me';
import authRouter from './routes/auth';
import userorderRouter from'./routes/userorders';
import commentsRouter from './routes/comments'

const app = express();
app.use(cookieParser());
const PORT = process.env.PORT || 3003;

app.use(cors({
  origin: ['http://localhost:3001', 'http://localhost:3002'],
  credentials: true,
}));
app.use(express.json());

// public routes (no API key required)
app.use('/posts', postsRouter);
app.use('/blog-categories', postCategoriesRouter);
app.use('/menus', menusRouter);
app.use('/sliders', slidersRouter);
app.use('/postBySlug', postBySlugRouter);
app.use('/getorders', getordersRouter);
app.use('/updateorders', updateordersRouter);
app.use('/signup', signupRouter);
app.use('/me', meRouter);
app.use('/auth', authRouter);
app.use('/userorders', userorderRouter);
app.use('/orders', ordersRouter);

// protect product-related and order routes with API key middleware 
app.use('/products', apiKeyMiddleware, productsRouter);
app.use('/productbyslug', apiKeyMiddleware, productBySlugRouter);
app.use('/related-products', apiKeyMiddleware, relatedProductsRouter);
app.use('/comments', apiKeyMiddleware, commentsRouter);
app.use('/product', apiKeyMiddleware, productRouter);
app.use('/product-categories', apiKeyMiddleware, productCategoriesRouter);
app.use('/attribute-values', apiKeyMiddleware, attributeValueRouter);
app.use('/attributes', apiKeyMiddleware, attributeRouter);

app.get('/', (req, res) => {
  res.send('API server is running');
});

app.listen(PORT, () => {
  console.log('Loaded API secret:', process.env.API_SECRET_NAME);
  console.log(`API server listening on http://localhost:${PORT}`);
});
