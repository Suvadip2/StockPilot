const { ValidationError } = require('../utils/AppError');

/**
 * Validates request body, query, and/or params using Zod schemas.
 */
function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      req.validated = {};

      if (schemas.body) {
        const parsedBody = schemas.body.parse(req.body ?? {});
        req.body = parsedBody;
        req.validated.body = parsedBody;
      }

      if (schemas.query) {
        req.validated.query = schemas.query.parse(req.query ?? {});
      }

      if (schemas.params) {
        req.validated.params = schemas.params.parse(req.params ?? {});
      }

      return next();
    } catch (err) {
      if (err?.name === 'ZodError') {
        const details = err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new ValidationError(details[0]?.message || 'Invalid request data', details));
      }
      return next(err);
    }
  };
}

module.exports = validate;

