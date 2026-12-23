// Compensations must never hide the original failure or prevent later cleanup.
module.exports = async function rollback(operation, context) {
  try {
    const result = await operation();
    if (result?.error) console.error(`Rollback failed: ${context}`);
  } catch (_error) {
    console.error(`Rollback failed: ${context}`);
  }
};
