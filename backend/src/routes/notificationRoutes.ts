import { Response, Router } from "express";
import { authenticate, AuthRequest } from "../middleware/auth";
import { Notification } from "../models/Notification";

const router = Router();

router.get("/", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const notifications = await Notification.find({ recipientId: req.user!.id })
      .sort({ createdAt: -1 })
      .limit(40);
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    res.status(200).json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id/read",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      const notification = await Notification.findOneAndUpdate(
        { _id: req.params.id, recipientId: req.user!.id },
        { isRead: true },
        { new: true }
      );
      if (!notification) {
        res.status(404).json({ error: "Notification not found" });
        return;
      }
      res.status(200).json({ notification });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/read-all",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      await Notification.updateMany(
        { recipientId: req.user!.id, isRead: false },
        { isRead: true }
      );
      res.status(200).json({ message: "All notifications marked as read" });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
