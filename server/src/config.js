// Reads settings from environment variables. A blank value counts as not set.
export function loadConfig(env) {
  const port = Number(env.PORT?.trim() || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a whole number from 1 to 65535.');
  }
  return {
    port,
    mongodbUri: env.MONGODB_URI?.trim() || undefined,
    githubToken: env.GITHUB_TOKEN?.trim() || undefined,
  };
}
