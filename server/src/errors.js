// An error with a message that is safe and useful to show to the user.
export class AppError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

// Turns any error into one that is safe to show, and logs it if it was unexpected.
export function toAppError(error) {
  if (error instanceof AppError) return error;
  // The next two come from Express itself, when it can't read the request.
  if (error.type === 'entity.parse.failed') {
    return new AppError(400, 'BAD_JSON', 'The request is not valid JSON.');
  }
  if (error.status >= 400 && error.status < 500) {
    return new AppError(error.status, 'BAD_REQUEST', 'The request could not be read.');
  }
  // Anything else is a bug: log it here, but don't show the details to the user.
  console.error(error);
  return new AppError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
}

// Express recognises an error handler by its four parameters, so `next` must stay.
export function handleErrors(error, req, res, next) {
  if (res.headersSent) return next(error);
  const { status, code, message, headers } = toAppError(error);
  res.status(status).set(headers).json({ error: { code, message } });
}
