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
import relatedPostsRouter from './routes/related-posts';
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
import orderinputRouter from './routes/orderinput'
import guesttokenRouter from './routes/guestToken'
import getviewbyslug from './routes/getviewbyslug'
import ticketsRouter from './routes/tickets'
import validateCouponRouter from './routes/validateCoupon'
import zarinpalRouter from './routes/zarinpal'
import vipdeadlineRouter from './routes/vipdeadline'
import formRouter from './routes/form'
import reactionsRouter from './routes/reactions'
import getreactionsRouter from './routes/getReactions'
import reactionsgetRouter from './routes/reactions-get'
import rateproductsRouter from './routes/rate-product'
import rateproductgetRouter from './routes/rateproduct-get'

const app = express();
app.set('trust proxy', 1);

app.use(cookieParser());
const PORT = process.env.PORT || 3003;

const allowedOrigins = [
  process.env.NEXT_PUBLIC_WEBOFEN,
  process.env.NEXT_PUBLIC_CMS_API,
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
];

app.use(
  cors({
    origin: true,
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
app.use('/auth', authRouter);
app.use('/userorders', userorderRouter);
app.use('/orders', apiKeyMiddleware, ordersRouter);
app.use('/comments', commentsRouter);
app.use('/getcomments', getcommentsRouter);
app.use('/hasBoughtProduct', hasBoughtProductRouter);
app.use('/ratings', apiKeyMiddleware, ratingsRouter);
app.use('/ratings-average', ratingsaverageRouter);
app.use('/coupons', couponsRouter);
app.use('/post-ratings', apiKeyMiddleware, postratingsRouter);
app.use('/pages-view', pagesviewRouter);
app.use('/get-pages-views', getpagesviewsRouter);
app.use('/guesttoken', guesttokenRouter);
app.use('/orderinput', orderinputRouter);
app.use('/getviewbyslug',getviewbyslug);
// protect product-related and order routes with API key middleware 
app.use('/products', apiKeyMiddleware, productsRouter);
app.use('/productbyslug', apiKeyMiddleware, productBySlugRouter);
app.use('/related-products', apiKeyMiddleware, relatedProductsRouter);
app.use('/related-posts', relatedPostsRouter);
app.use('/tickets', ticketsRouter);
app.use('/validateCoupon', validateCouponRouter);
app.use('/zarinpal', zarinpalRouter);
app.use('/vipdeadline', vipdeadlineRouter);
app.use('/form', formRouter);
app.use('/reactions', reactionsRouter);
app.use('/getReactions', getreactionsRouter);
app.use('/reactions-get', reactionsgetRouter);
app.use('/rate-product', rateproductsRouter);
app.use('/rateproduct-get', rateproductgetRouter);

app.get('/', (req, res) => {
  res.send('API server is running');
});

app.listen(PORT, () => {
  console.log('Loaded API secret:', process.env.API_SECRET_NAME);
  console.log(`API server listening on http://localhost:${PORT}`);
});
