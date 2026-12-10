import { Router, type Request, type Response } from "express";
import { currentUserId } from "../middleware/auth.js";
import { DOCUMENT_TYPES, VERSION_PATTERN, type DocumentType } from "../lib/consentDocuments.js";
import { getConsent, listConsents, recordConsent } from "../models/termsConsent.js";

/**
 * Current version per document type. Configuration-driven: a type without a version is "not available"
 * (it cannot be accepted and is reported with currentVersion null). The values are opaque identifiers
 * chosen by the owner; nothing here asserts that any document text exists or is approved.
 */
export type ConsentVersions = Partial<Record<DocumentType, string | undefined>>;

const isDocumentType = (v: unknown): v is DocumentType => typeof v === "string" && (DOCUMENT_TYPES as readonly string[]).includes(v);

/**
 * Mounted at /me/consent behind requireAuth. The user is ALWAYS the verified token user.
 * Plumbing only (decision 21): nothing in the application is blocked by missing consent and no user is
 * ever marked as accepted automatically. A bare string means the terms version (original signature).
 */
export function createConsentRouter(versionsOrTerms: string | ConsentVersions) {
  const versions: ConsentVersions = typeof versionsOrTerms === "string" ? { terms: versionsOrTerms } : { ...versionsOrTerms };
  const router = Router();

  router.get("/", async (req: Request, res: Response) => {
    try {
      const userId = currentUserId(req);
      const documents: Record<string, { currentVersion: string | null; accepted: boolean; acceptedAt: string | null }> = {};
      for (const type of DOCUMENT_TYPES) {
        const current = versions[type];
        const row = current ? await getConsent(userId, current, type) : undefined;
        documents[type] = {
          currentVersion: current ?? null,
          accepted: Boolean(row),
          acceptedAt: row ? new Date(row.accepted_at).toISOString() : null,
        };
      }
      const configured = Object.values(documents).filter((d) => d.currentVersion !== null);
      const terms = documents.terms!;
      return res.json({
        // Original contract (terms only), unchanged.
        currentTermsVersion: terms.currentVersion,
        accepted: terms.accepted,
        acceptedVersion: terms.accepted ? terms.currentVersion : null,
        acceptedAt: terms.acceptedAt,
        // Informational additions.
        documents,
        allCurrentAccepted: configured.length > 0 && configured.every((d) => d.accepted),
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Failed to fetch consent" });
    }
  });

  /** The caller's own recorded acceptances (append-only history), newest first. */
  router.get("/history", async (req: Request, res: Response) => {
    try {
      const rows = await listConsents(currentUserId(req));
      return res.json({
        history: rows.map((r) => ({
          documentType: r.document_type,
          version: r.terms_version,
          acceptedAt: new Date(r.accepted_at).toISOString(),
        })),
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Failed to fetch consent history" });
    }
  });

  /**
   * Body: { documentType?: "terms" | "privacy" (default "terms"), version?: string, termsVersion?: string }.
   * `termsVersion` is the original field and is accepted for the terms document only. Any other field
   * (including a user id) is ignored.
   */
  router.post("/", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;

      const rawType = body.documentType;
      if (rawType !== undefined && !isDocumentType(rawType)) {
        return res.status(400).json({ error: "Unknown documentType" });
      }
      const documentType: DocumentType = rawType ?? "terms";

      if (documentType !== "terms" && body.termsVersion !== undefined) {
        return res.status(400).json({ error: "termsVersion applies to the terms document only" });
      }
      const candidates = [body.version, documentType === "terms" ? body.termsVersion : undefined].filter((v) => v !== undefined);
      const version = candidates[0];
      if (candidates.length === 0 || typeof version !== "string" || !VERSION_PATTERN.test(version) || candidates.some((v) => v !== version)) {
        return res.status(400).json({ error: "Invalid or missing version" });
      }

      const current = versions[documentType];
      if (!current) {
        return res.status(400).json({ error: "This document type is not available" });
      }
      if (version !== current) {
        return res.status(400).json({ error: "Version is not the current version" });
      }

      const { consent, created } = await recordConsent(currentUserId(req), current, documentType);
      const acceptedAt = new Date(consent.accepted_at).toISOString();
      return res.status(created ? 201 : 200).json({
        documentType,
        version: current,
        acceptedAt,
        // Original response field, kept for the terms document only.
        ...(documentType === "terms" ? { termsVersion: current } : {}),
      });
    } catch (err) {
      if ((err as { code?: string })?.code === "23503") {
        // FK to neon_auth.users_sync: the Stack user has not been synced yet.
        return res.status(409).json({ error: "User profile not ready, retry shortly" });
      }
      console.error(err);
      return res.status(500).json({ error: "Failed to record consent" });
    }
  });

  return router;
}
