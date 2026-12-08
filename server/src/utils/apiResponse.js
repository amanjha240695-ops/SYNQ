/**
 * Sends a standardized JSON response across all API endpoints.
 * @param {object} res - Express response object
 * @param {number} statusCode - HTTP status code
 * @param {boolean} success - Operation status flag
 * @param {string} message - Human-readable response message
 * @param {object|array|null} data - Payload data
 */
const sendResponse = (res, statusCode, success, message, data = null) => {
  const response = {
    success,
    message,
  };

  if (data !== null) {
    response.data = data;
  }

  return res.status(statusCode).json(response);
};

module.exports = sendResponse;