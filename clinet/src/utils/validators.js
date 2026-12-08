/**
 * Validates registration form fields on the client before API submission.
 */
export const validateRegisterForm = ({ name, email, password, dateOfBirth, username }) => {
  if (!name || name.trim().length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    return 'Please enter a valid email address.';
  }
  if (!password || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  if (!dateOfBirth) {
    return 'Please select your date of birth.';
  }
  if (new Date(dateOfBirth) > new Date()) {
    return 'Date of birth cannot be in the future.';
  }
  if (username && !/^[a-zA-Z0-9_]{3,20}$/.test(username.trim())) {
    return 'Username must be 3-20 characters using letters, numbers, or underscores.';
  }
  return null;
};

/**
 * Validates login form fields.
 */
export const validateLoginForm = ({ identifier, password }) => {
  if (!identifier || !identifier.trim()) {
    return 'Please enter your email or username.';
  }
  if (!password) {
    return 'Please enter your password.';
  }
  return null;
};