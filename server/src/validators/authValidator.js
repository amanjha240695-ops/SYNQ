/**
 * Validates user registration payload fields.
 * @param {object} payload - Request body
 * @returns {{ isValid: boolean, errors: string[] }}
 */
const validateRegisterInput = ({ name, email, password, dateOfBirth, username }) => {
  const errors = [];

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.push('Name must be at least 2 characters long.');
  }

  if (!email || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    errors.push('Please provide a valid email address.');
  }

  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }

  if (!dateOfBirth) {
    errors.push('Date of birth is required.');
  } else {
    const dob = new Date(dateOfBirth);
    if (Number.isNaN(dob.getTime()) || dob > new Date()) {
      errors.push('Please provide a valid date of birth.');
    }
  }

  if (username && !/^[a-z0-9_]{3,20}$/.test(username.toLowerCase().trim())) {
    errors.push('Preferred username must be 3-20 characters using letters, numbers, or underscores.');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Validates user login payload fields.
 * @param {object} payload - Request body
 * @returns {{ isValid: boolean, errors: string[] }}
 */
const validateLoginInput = ({ identifier, password }) => {
  const errors = [];

  if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
    errors.push('Email or username is required.');
  }

  if (!password || typeof password !== 'string') {
    errors.push('Password is required.');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

module.exports = {
  validateRegisterInput,
  validateLoginInput,
};