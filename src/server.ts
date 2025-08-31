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
import signupRouter from './routes/signup';
import meRouter from './routes/me';
import authRouter from './routes/auth';
import userorderRouter from'./routes/userorders';
import commentsRouter from './routes/comments'
import getcommentsRouter from './routes/getcomments'
import hasBoughtProductRouter from './routes/hasBoughtProduct'
import ratingsRouter from './routes/ratings'
import ratingsaverageRouter from './routes/ratings-average'
import couponsRouter from './routes/coupons'
import postratingsRouter from './routes/post-ratings'
import pagesviewRouter from './routes/pages-view'
import getpagesviewsRouter from './routes/get-pages-view'

const app = express();
app.use(cookieParser());
const PORT = process.env.PORT || 3003;

const allowedOrigins = [
  process.env.NEXT_PUBLIC_WEBOFEN || "http://localhost:3002",
  process.env.NEXT_PUBLIC_CMS_API || "http://localhost:3001",
];

// Add localhost fallbacks
const localhostOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:3002",
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin || // allow non-browser requests (e.g. Postman, curl)
        allowedOrigins.includes(origin) ||
        localhostOrigins.includes(origin)
      ) {
        callback(null, true);
      } else {
        console.error("❌ Blocked by CORS:", origin);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);



app.use(express.json());

// public routes (no API key required)
app.use('/posts', postsRouter);
app.use('/blog-categories', postCategoriesRouter);
app.use('/menus', menusRouter);
app.use('/sliders', slidersRouter);
app.use('/postBySlug', apiKeyMiddleware, postBySlugRouter);
app.use('/getorders', getordersRouter);
app.use('/updateorders', updateordersRouter);
app.use('/signup', signupRouter);
app.use('/me', apiKeyMiddleware, meRouter);
app.use('/auth', apiKeyMiddleware, authRouter);
app.use('/userorders', userorderRouter);
app.use('/orders', apiKeyMiddleware, ordersRouter);
app.use('/comments', apiKeyMiddleware, commentsRouter);
app.use('/getcomments', getcommentsRouter);
app.use('/hasBoughtProduct', hasBoughtProductRouter);
app.use('/ratings', apiKeyMiddleware, ratingsRouter);
app.use('/ratings-average', ratingsaverageRouter);
app.use('/coupons', couponsRouter);
app.use('/post-ratings', apiKeyMiddleware, postratingsRouter);
app.use('/pages-view', pagesviewRouter);
app.use('/get-pages-views', getpagesviewsRouter);

// protect product-related and order routes with API key middleware 
app.use('/products', apiKeyMiddleware, productsRouter);
app.use('/productbyslug', apiKeyMiddleware, productBySlugRouter);
app.use('/related-products', apiKeyMiddleware, relatedProductsRouter);


app.get('/', (req, res) => {
  res.send('API server is running');
});

app.listen(PORT, () => {
  console.log('Loaded API secret:', process.env.API_SECRET_NAME);
  console.log(`API server listening on http://localhost:${PORT}`);
});
