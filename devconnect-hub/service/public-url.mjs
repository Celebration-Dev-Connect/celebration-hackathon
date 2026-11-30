export const publicPath = (env, path) => `${env.PUBLIC_BASE_PATH ?? ""}${path}`;

export const oauthCallbackUrl = (env) => `${env.PUBLIC_ORIGIN}${publicPath(env, "/auth/callback")}`;
