import sql from "../config/db.js";

export interface Image {
  id: number;
  collection_id: number;
  image_url: string;
  public_id: string;
}

// ---------------- CREATE TABLE ----------------
export async function createImageTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS Image (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      collection_id UUID NOT NULL REFERENCES Collection(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      public_id TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;
  console.log("✅ Table 'Image' ready");
}

// ---------------- ADD IMAGE ----------------
/**
 * Owner-scoped insert: the row is created only if the collection's album belongs to userId
 * (the authenticated user from req.auth, never a client-supplied id). The ownership check and the
 * INSERT are one statement, so a collection deleted between a separate check and the insert cannot
 * receive the image. Returns undefined when the collection is missing or not owned.
 */
export async function addImage(collection_id: string, userId: string, image_url: string, public_id: string) {
  const [newImage] = (await sql`
    INSERT INTO Image (collection_id, image_url, public_id)
    SELECT c.id, ${image_url}::text, ${public_id}::text
    FROM Collection c
    JOIN Album a ON a.id = c.album_id
    WHERE c.id = ${collection_id} AND a.user_id = ${userId}
    RETURNING *;
  `) as Image[];

  if (newImage) console.log(`✅ Image added to collection ${collection_id}`);
  return newImage;
}

// ---------------- GET IMAGES BY COLLECTION ----------------
export async function getImagesByCollectionId(collection_id: string, userId: string) {
  const images = await sql`
    SELECT i.* FROM Image i
    JOIN Collection c ON i.collection_id = c.id
    JOIN Album a ON c.album_id = a.id
    WHERE i.collection_id = ${collection_id} AND a.user_id = ${userId};
  ` as Image[];
  console.log(`✅ Fetched images for collection ${collection_id}`);
  return images;
}

// ---------------- GET IMAGE BY ID ----------------
export async function getImageById(id: string, userId: string) {
  const [image] = await sql`
    SELECT i.* FROM Image i
    JOIN Collection c ON i.collection_id = c.id
    JOIN Album a ON c.album_id = a.id
    WHERE i.id = ${id} AND a.user_id = ${userId};
  ` as Image[];
  console.log(`✅ Fetched image ${id}`);
  return image;
}

// ---------------- DELETE IMAGE ----------------
/**
 * Owner-scoped delete (F5): removes the image only if its album belongs to userId, in the same statement.
 * Returns the removed row's id and public_id, or null when nothing matched (missing or not owned:
 * callers must treat both the same, as 404).
 */
export async function deleteImage(id: string, userId: string): Promise<{ id: string; public_id: string } | null> {
  const rows = (await sql`
    DELETE FROM Image
    WHERE id = ${id}
      AND collection_id IN (
        SELECT c.id FROM Collection c JOIN Album a ON a.id = c.album_id WHERE a.user_id = ${userId}
      )
    RETURNING id, public_id;
  `) as { id: string; public_id: string }[];
  const removed = rows[0] ?? null;
  if (removed) console.log(`🗑️ Image ${id} deleted`);
  return removed;
}
