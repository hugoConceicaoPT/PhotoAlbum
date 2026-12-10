import { Router, type Request, type RequestHandler, type Response } from "express";
import { v2 as cloudinary } from "cloudinary";
import { addImage, deleteImage, getImageById, getImagesByCollectionId, type Image } from "../models/image.js";
import { getCollectionById } from "../models/collection.js";
import fs from "fs/promises";
import { currentUserId } from "../middleware/auth.js";
import { isUuid } from "../lib/validation.js";
import type { AppConfig } from "../config/env.js";
import { readLimiter, uploadFileBudget, uploadLimiter, writeLimiter } from "../middleware/security.js";
import type { ImageUrlSigner } from "../lib/imageUrlSigner.js";
import { ImageRejectedError, processImage } from "../imageProcessing/index.js";
import {
  MAX_UPLOAD_FILES,
  UPLOAD_FIELD_NAME,
  createUploadParser,
  mapUploadError,
  requestSizeGuard,
} from "../middleware/uploadLimits.js";

// Cloudinary config (from .env)
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
});

/**
 * Mounted at /images behind requireAuth (see app.ts). The upload route carries its own
 * per-user rate limiter, placed before multer so rejected requests never write temp files.
 */
export function createImageRouter(
  config: AppConfig,
  signer: ImageUrlSigner,
  // Shared per-user read/write limiters from app.ts (one counter per class across all routes).
  limiters: { read?: RequestHandler; write?: RequestHandler } = {}
) {
  const router = Router();
  const read = limiters.read ?? readLimiter(config);
  const write = limiters.write ?? writeLimiter(config);

  // Approved Multer limits (decision 7), temporary disk files, early client-value gates. See middleware/uploadLimits.ts.
  const upload = createUploadParser(config.maxUploadBytes);

  // ---------------- GET IMAGES BY COLLECTION ----------------
  router.get("/collection/:collectionId", read, async (req: Request, res: Response) => {
    try {
      const { collectionId } = req.params;
      if (!isUuid(collectionId)) return res.status(404).json({ error: "Collection not found" });
      const userId = currentUserId(req);
      if (!(await getCollectionById(collectionId, userId))) {
        return res.status(404).json({ error: "Collection not found" });
      }
      const images = await getImagesByCollectionId(collectionId, userId);

      const signedImages = await Promise.all(
        images.map(async (img) => {
          const { url, expiresAt } = await signer.getReadUrl(img.public_id);
          return {
            ...img, // legacy fields (image_url, public_id) kept for existing consumers; deprecated
            signed_url: url, // legacy name, same value as `url`; deprecated
            url,
            expiresAt: expiresAt.toISOString(),
          };
        })
      );

      res.set("Cache-Control", "private, no-store");
      return res.json(signedImages);
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Failed to fetch images for collection" });
    }
  });

  // ---------------- MULTI IMAGE UPLOAD ----------------
  router.post(
    "/upload/:collectionId",
    uploadLimiter(config),
    requestSizeGuard(config.maxUploadBytes), // aggregate size cap before Multer reads anything
    upload.array(UPLOAD_FIELD_NAME, MAX_UPLOAD_FILES), // field name must be exactly "images"
    mapUploadError, // multipart parse failures -> 400 (not 500)
    uploadFileBudget(config), // per-user file budget, counted after multer; removes temp files when over budget
    async (req: Request, res: Response) => {
      const files = (req.files ?? []) as Express.Multer.File[];
      const sanitizedPaths: string[] = []; // sanitized copies written by this request (also temporary)
      let outcome: Outcome;
      try {
        outcome = await handleUpload(req, files, sanitizedPaths);
      } finally {
        // Every temp file is removed BEFORE the response is sent, on every exit path.
        await Promise.all([...files.map((f) => f.path), ...sanitizedPaths].map((p) => fs.unlink(p).catch(() => undefined)));
      }
      return res.status(outcome.status).json(outcome.body);
    }
  );

  type Outcome = { status: number; body: object };

  async function handleUpload(req: Request, files: Express.Multer.File[], sanitizedPaths: string[]): Promise<Outcome> {
    try {
      const { collectionId } = req.params;
      if (!isUuid(collectionId)) return { status: 404, body: { error: "Collection not found" } };
      if (files.length === 0) return { status: 400, body: { error: "No image files provided" } };

      // Ownership check (also gives the collection name for the folder)
      const collection = await getCollectionById(collectionId, currentUserId(req));
      if (!collection) return { status: 404, body: { error: "Collection not found" } };

      // Validate and sanitize EVERY file (magic bytes vs declared MIME, dimension limits, full decode and
      // re-encode without metadata) BEFORE anything leaves this server. One file at a time, so at most one
      // image is decoded by this request. The sanitized bytes, not the client's bytes, are what is uploaded.
      // The temp name uses only the multer-generated name plus the extension of the DETECTED type.
      for (const file of files) {
        let processed;
        try {
          processed = await processImage(file.path, {
            variants: ["original"],
            declaredMime: file.mimetype,
            clientFilename: file.originalname,
          });
        } catch (err) {
          if (err instanceof ImageRejectedError) return { status: 400, body: { error: "Invalid image file" } };
          throw err;
        }
        const original = processed.original;
        if (!original) throw new Error("image pipeline returned no original");
        const sanitizedPath = `${file.path}.sanitized.${original.extension}`;
        sanitizedPaths.push(sanitizedPath);
        await fs.writeFile(sanitizedPath, original.data);
      }

      const folderName = `collections/${collection.name.replace(/\s+/g, "_")}`;
      const uploadedImages: Image[] = [];

      // Upload each sanitized file sequentially
      for (const sanitizedPath of sanitizedPaths) {
        const uploadResult = await cloudinary.uploader.upload(sanitizedPath, {
          folder: folderName,
          type: "authenticated",
        });

        // Owner comes from the verified identity only; the insert re-checks ownership in SQL.
        const newImage = await addImage(collectionId, currentUserId(req), uploadResult.secure_url, uploadResult.public_id);
        if (!newImage) return { status: 400, body: { error: "Problem inserting image on database" } };
        uploadedImages.push(newImage);
      }

      return {
        status: 201,
        body: {
          message: `✅ Uploaded ${uploadedImages.length} image(s) to ${folderName}`,
          images: uploadedImages,
        },
      };
    } catch (err) {
      console.error(err);
      return { status: 500, body: { error: "Image upload failed" } };
    }
  }

  // ---------------- DELETE IMAGE ----------------
  router.delete("/:id", write, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (!isUuid(id)) return res.status(404).json({ error: "Image not found" });

      const userId = currentUserId(req);
      // Route-level ownership check (kept as an additional protection; deleteImage re-checks in SQL).
      const image = await getImageById(id, userId);
      if (!image) return res.status(404).json({ error: "Image not found" });

      const { public_id } = image;

      // Delete from Cloudinary
      await cloudinary.uploader.destroy(public_id);

      const collectionName = public_id.split("/")[1]; // assuming your folder structure: collections/<collectionName>/<imageId>
      const folderName = `collections/${collectionName}`;

      const result = await cloudinary.api.resources({
        type: "authenticated",
        prefix: folderName,
        max_results: 1,
      });

      if (result.resources.length === 0) {
        await cloudinary.api.delete_folder(folderName);
        console.log(`✅ Folder ${folderName} deleted because it was empty`);
      }

      // Delete from DB
      // Owner-scoped in SQL (id AND authenticated owner). null = no longer exists / not owned.
      if (!(await deleteImage(id, userId))) return res.status(404).json({ error: "Image not found" });

      return res.json({ message: "✅ Image deleted successfully" });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Failed to delete image" });
    }
  });

  return router;
}
