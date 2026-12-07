import { NotFoundError } from "../../shared/errors/AppError";
import { Notification } from "./notification.model";

export const listNotifications = async (recipientId: string) => {
  const notifications = await Notification.find({ recipientId })
    .sort({ createdAt: -1 })
    .limit(40);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return { notifications, unreadCount };
};

export const markAsRead = async (id: string, recipientId: string) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipientId },
    { isRead: true },
    { new: true }
  );
  if (!notification) {
    throw new NotFoundError("Notification not found");
  }
  return notification;
};

export const markAllAsRead = async (recipientId: string) => {
  await Notification.updateMany(
    { recipientId, isRead: false },
    { isRead: true }
  );
};
