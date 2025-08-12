import express from "express";
import fetch from "node-fetch";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

const CREATE_COMMENT_NO_PARENT = `
  mutation CreateComment(
    $fullName: String!
    $email: String!
    $subject: String
    $body: String!
    $contentType: String!
    $pageSlug: String!
  ) {
    createComment(
      data: {
        fullName: $fullName
        email: $email
        subject: $subject
        body: $body
        contentType: $contentType
        pageSlug: $pageSlug
        status: "pending"
      }
    ) {
      id
      fullName
      pageSlug
    }
  }
`;

const CREATE_COMMENT_WITH_PARENT = `
  mutation CreateComment(
    $fullName: String!
    $email: String!
    $subject: String
    $body: String!
    $contentType: String!
    $pageSlug: String!
    $parentId: ID!
  ) {
    createComment(
      data: {
        fullName: $fullName
        email: $email
        subject: $subject
        body: $body
        contentType: $contentType
        pageSlug: $pageSlug
        status: "pending"
        parent: { connect: { id: $parentId } }
      }
    ) {
      id
      fullName
      pageSlug
      parent { id }
    }
  }
`;

const CREATE_COMMENT_WITH_PARENT_AND_ORDERITEM = `
  mutation CreateComment(
    $fullName: String!
    $email: String!
    $subject: String
    $body: String!
    $contentType: String!
    $pageSlug: String!
    $parentId: ID
    $orderItemId: ID
  ) {
    createComment(
      data: {
        fullName: $fullName
        email: $email
        subject: $subject
        body: $body
        contentType: $contentType
        pageSlug: $pageSlug
        status: "pending"
        parent: $parentId ? { connect: { id: $parentId } } : null
        orderItem: $orderItemId ? { connect: { id: $orderItemId } } : null
      }
    ) {
      id
      fullName
      pageSlug
      parent { id }
      orderItem { id }
    }
  }
`;

// Query to check existing comments for a given order item
const CHECK_COMMENT_BY_ORDERITEM = `
  query CommentsByOrderItem($orderItemId: ID!) {
    comments(where: { orderItem: { id: $orderItemId } }) {
      id
    }
  }
`;

// Query to get the latest order items for a user and product
const GET_LATEST_ORDERITEM = `
  query GetLatestOrderItem($userId: ID!, $productId: ID!) {
    orders(
      where: { user: { id: $userId } }
      orderBy: { createdAt: desc }
      take: 10
    ) {
      id
      items(where: { variant: { product: { id: $productId } } }) {
        id
      }
    }
  }
`;

router.post("/", async (req, res) => {
  const {
    fullName,
    email,
    subject,
    body,
    contentType,
    pageSlug,
    parentId,
    productId,
  } = req.body;

  if (!fullName || !email || !body || !contentType || !pageSlug) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (!["post", "product"].includes(contentType)) {
    return res.status(400).json({ error: "Invalid contentType" });
  }

  if (contentType === "product" && !productId) {
    return res.status(400).json({ error: "Missing productId for product comment" });
  }

  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ error: "You must be logged in to comment." });
  }

  try {
    const secret = process.env.AUTH_SECRET || "this-is-a-secure-secret";
    const decoded = jwt.verify(token, secret) as { userId: string };
    const userId = decoded.userId;

    if (contentType === "product") {
      // Verify user purchased product
      const productCheck = await fetch(
        `http://localhost:3003/hasBoughtProduct?productId=${encodeURIComponent(String(productId))}`,
        {
          headers: { Cookie: req.headers.cookie || "" },
        }
      );

      if (!productCheck.ok) {
        const errText = await productCheck.text();
        return res.status(500).json({ error: `Purchase check failed: ${errText}` });
      }

      const productData = await productCheck.json();
      if (!productData?.hasBought) {
        return res.status(403).json({ error: "You must have purchased this product to comment." });
      }

      // Get latest order item for this user and product
      const orderItemsData = await graphqlRequest(GET_LATEST_ORDERITEM, {
        userId,
        productId,
      });

      // Flatten and pick first order item from latest orders
      let latestOrderItemId: string | undefined;
      const orders = orderItemsData?.orders || [];
      for (const order of orders) {
        if (order.items.length > 0) {
          latestOrderItemId = order.items[0].id;
          break;
        }
      }

      if (!latestOrderItemId) {
        return res.status(400).json({ error: "No valid order item found to comment on." });
      }

      // Check if comment already exists for that order item
      const existingCommentsData = await graphqlRequest(CHECK_COMMENT_BY_ORDERITEM, {
        orderItemId: latestOrderItemId,
      });

      if (existingCommentsData?.comments?.length > 0) {
        return res.status(403).json({ error: "You have already commented for your latest purchase of this product." });
      }

      // Add orderItemId to variables for mutation
      const variables: Record<string, any> = {
        fullName,
        email,
        subject: subject || "",
        body,
        contentType,
        pageSlug,
        parentId: parentId || null,
        orderItemId: latestOrderItemId,
      };

      // Use mutation with optional parent and orderItem
      const mutation = CREATE_COMMENT_WITH_PARENT_AND_ORDERITEM;

      const data = await graphqlRequest(mutation, variables);
      return res.status(201).json({ comment: data.createComment });
    } else {
      // For posts, just create comment normally
      let mutation = CREATE_COMMENT_NO_PARENT;
      const variables: Record<string, any> = {
        fullName,
        email,
        subject: subject || "",
        body,
        contentType,
        pageSlug,
      };

      if (parentId) {
        mutation = CREATE_COMMENT_WITH_PARENT;
        variables.parentId = parentId;
      }

      const data = await graphqlRequest(mutation, variables);
      return res.status(201).json({ comment: data.createComment });
    }
  } catch (error: unknown) {
    console.error("Error creating comment:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "name" in error &&
      ((error as any).name === "JsonWebTokenError" ||
        (error as any).name === "TokenExpiredError")
    ) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    return res.status(500).json({ error: "Server error creating comment" });
  }
});

export default router;
