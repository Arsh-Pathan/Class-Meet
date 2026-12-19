import { Router } from 'express';
import { deleteStudent, getAdminStats, listStudents } from '../db/database.js';
import { requireAdmin } from '../middleware/auth.js';
import type { RoomManager } from '../socket/roomManager.js';
import { sanitizeText } from '../utils/security.js';

export function createAdminRouter(getRoomManager: () => RoomManager | null): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get('/stats', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const stats = getAdminStats();
    const activeParticipants = getRoomManager()?.getTotalLiveParticipants() ?? 0;
    res.json({ stats: { ...stats, activeParticipants } });
  });

  router.get('/students', (req, res) => {
    const search = sanitizeText(req.query.q, 120);
    const students = listStudents(search);
    res.json({ students });
  });

  router.delete('/students/:id', (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const deleted = deleteStudent(id);
    if (!deleted) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
