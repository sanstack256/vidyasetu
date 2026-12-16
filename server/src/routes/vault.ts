import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const saveVaultSchema = z.object({
  itemType: z.enum(['lesson', 'book']),
  itemId: z.union([z.string().min(1), z.number().int().positive()]).transform(String),
});

interface VaultRow {
  id: number;
  user_id: number;
  item_type: 'lesson' | 'book';
  item_id: string;
  saved_at: string;
}

export function createVaultRouter(db: DatabaseAdapter): Router {
  const router = Router();

  function getUserVault(userId: number) {
    const items = db
      .prepare('SELECT id, user_id, item_type, item_id, saved_at FROM offline_vault WHERE user_id = ? ORDER BY saved_at DESC')
      .all<VaultRow>(userId);

    let totalKb = 0;
    const enriched = items.map((item) => {
      let sizeKb = 0;
      if (item.item_type === 'lesson') {
        const l = db.prepare('SELECT size_kb FROM lessons WHERE id = ?').get<{ size_kb: number }>(Number(item.item_id));
        sizeKb = l?.size_kb ?? 68;
      } else {
        const b = db
          .prepare('SELECT size_kb FROM library_books WHERE id = ?')
          .get<{ size_kb: number }>(Number(item.item_id.replace(/^book-/, '')));
        sizeKb = b?.size_kb ?? 12;
      }
      totalKb += sizeKb;
      return {
        id: item.id,
        itemType: item.item_type,
        itemId: item.item_id,
        sizeKb,
        savedAt: item.saved_at,
      };
    });

    return { items: enriched, totalKb };
  }

  router.get('/', requireAuth, (req, res) => {
    res.json(getUserVault(req.user!.id));
  });

  router.post('/', requireAuth, (req, res) => {
    const parsed = saveVaultSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vault item' });
      return;
    }

    db.prepare(
      'INSERT OR IGNORE INTO offline_vault (user_id, item_type, item_id, saved_at) VALUES (?, ?, ?, ?)',
    ).run(req.user!.id, parsed.data.itemType, parsed.data.itemId, new Date().toISOString());

    res.status(201).json(getUserVault(req.user!.id));
  });

  router.delete('/:itemType/:itemId', requireAuth, (req, res) => {
    const { itemType, itemId } = req.params;
    if (itemType !== 'lesson' && itemType !== 'book') {
      res.status(400).json({ error: 'Invalid itemType' });
      return;
    }

    db.prepare('DELETE FROM offline_vault WHERE user_id = ? AND item_type = ? AND item_id = ?').run(
      req.user!.id,
      itemType,
      itemId,
    );

    res.json(getUserVault(req.user!.id));
  });

  return router;
}
