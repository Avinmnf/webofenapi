// src/routes/comments.ts
import express from "express";
import fetch from "node-fetch";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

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

router.post("/", async (req, res) => {
  const {
    fullName,
    email,
    subject,
    body,
    contentType,
    pageSlug,
    parentId,
    productId, // <-- added: must be the DB ID when contentType === 'product'
  } = req.body;

  // Basic required fields
  if (!fullName || !email || !body || !contentType || !pageSlug) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (!["post", "product"].includes(contentType)) {
    return res.status(400).json({ error: "Invalid contentType" });
  }

  // For product comments, productId is mandatory (we check purchase by ID)
  if (contentType === "product" && !productId) {
    return res
      .status(400)
      .json({ error: "Missing productId for product comment" });
  }

  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ error: "You must be logged in to comment." });
  }

  try {
    const secret =
      process.env.AUTH_SECRET || "this-is-a-secure-secret";

    const decoded = jwt.verify(token, secret) as { userId: string };
    const userId = decoded.userId;

    // If contentType is 'product', verify the user has purchased the product
    if (contentType === "product") {
      // Call internal checker with **productId** (not slug)
      const productCheck = await fetch(
        `http://localhost:3003/hasBoughtProduct?productId=${encodeURIComponent(
          String(productId)
        )}`,
        {
          // forward cookies so the checker can verify auth if needed
          headers: {
            Cookie: req.headers.cookie || "",
          },
        }
      );

      if (!productCheck.ok) {
        const errText = await productCheck.text();
        return res
          .status(500)
          .json({ error: `Purchase check failed: ${errText}` });
      }

      const productData = (await productCheck.json()) as {
        hasBought?: boolean;
      };

      if (!productData?.hasBought) {
        return res.status(403).json({
          error: "You must have purchased this product to comment.",
        });
      }
    }

    // Prepare the mutation and variables
    let mutation = CREATE_COMMENT_NO_PARENT;
    const variables: Record<string, any> = {
      fullName,
      email,
      subject: subject || "",
      body,
      contentType,
      pageSlug, // keep slug for CMS display/SEO mapping
    };

    if (parentId) {
      mutation = CREATE_COMMENT_WITH_PARENT;
      variables.parentId = parentId;
    }

    // Call Keystone GraphQL API to create the comment
    const data = await graphqlRequest(mutation, variables);

    return res.status(201).json({ comment: data.createComment });
  } catch (error: unknown) {
    console.error("Error creating comment:", error);

    // JWT errors → 401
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
