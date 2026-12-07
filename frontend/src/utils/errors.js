export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.error?.message || err?.message || fallback;
}

export function extractFieldErrors(err) {
  return err?.response?.data?.error?.details || {};
}
