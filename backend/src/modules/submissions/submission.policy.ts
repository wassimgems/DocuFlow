import { ForbiddenError } from "../../shared/errors/AppError";
import { ISubmission, ISubmissionComment } from "./submission.model";

export const assertCanAccessSubmission = (
  submission: ISubmission,
  user: { id: string; role: string },
  message = "Forbidden: you can only access your own submissions"
): void => {
  if (user.role === "signer" && submission.signerId.toString() !== user.id) {
    throw new ForbiddenError(message);
  }
};

export const sanitizeSubmissionForRole = (
  submission: ISubmission,
  role: string
) => {
  const obj = submission.toObject();
  if (role === "signer") {
    delete obj.internalNotes;
    obj.comments = (obj.comments || []).filter(
      (c: ISubmissionComment) => c.visibility === "public"
    );
  }
  return obj;
};
