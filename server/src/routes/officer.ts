import { Router } from 'express';
import type { DatabaseAdapter } from '../db/database.js';
import { requireRole } from '../middleware/auth.js';

interface SchoolRow {
  id: number;
  name: string;
  cluster_name: string;
  active_learners: number;
  last_synced_at: string;
}

export function createOfficerRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/overview', requireRole('officer', 'admin'), (_req, res) => {
    const schools = db.prepare('SELECT * FROM schools ORDER BY id ASC').all<SchoolRow>();
    const activeLearners = schools.reduce((sum, s) => sum + s.active_learners, 0);
    const schoolsSynced = schools.length;

    const totalPublishedLessons =
      db.prepare("SELECT COUNT(*) as count FROM lessons WHERE status = 'published'").get<{ count: number }>()?.count ?? 1;

    const progressRows = db
      .prepare('SELECT grade, language, completed FROM activity_progress')
      .all<{ grade: number; language: string; completed: number }>();

    const completedTotal = progressRows.filter((p) => p.completed === 1).length;
    const completionRate = Math.min(100, Math.round((completedTotal / Math.max(1, totalPublishedLessons)) * 100));

    const classCompletion = [1, 2, 3, 4, 5].map((grade) => {
      const gradeLessons =
        db
          .prepare("SELECT COUNT(*) as count FROM lessons WHERE status = 'published' AND grade = ?")
          .get<{ count: number }>(grade)?.count ?? 1;
      const done = progressRows.filter((p) => p.grade === grade && p.completed === 1).length;
      return {
        grade,
        completedCount: done,
        percent: Math.min(100, Math.round((done / Math.max(1, gradeLessons)) * 100)),
      };
    });

    const langCounts: Record<'en' | 'kn' | 'hi', number> = { en: 0, kn: 0, hi: 0 };
    for (const p of progressRows) {
      if (p.language === 'en' || p.language === 'kn' || p.language === 'hi') {
        langCounts[p.language] += 1;
      }
    }
    const totalLang = langCounts.en + langCounts.kn + langCounts.hi || 1;
    const languageShares = {
      en: Math.round((langCounts.en / totalLang) * 100),
      kn: Math.round((langCounts.kn / totalLang) * 100),
      hi: Math.round((langCounts.hi / totalLang) * 100),
    };

    res.json({
      kpis: {
        activeLearners,
        completionRate,
        schoolsSynced,
        totalPublishedLessons,
      },
      classCompletion,
      languageShares,
      schools: schools.map((s) => ({
        id: s.id,
        name: s.name,
        clusterName: s.cluster_name,
        activeLearners: s.active_learners,
        lastSyncedAt: s.last_synced_at,
      })),
    });
  });

  return router;
}
