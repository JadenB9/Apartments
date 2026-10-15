// Provided by the hashedPublicDir plugin in vite.config.ts: maps a file under
// public/ to its built name (hashed for data/*.json, unchanged in dev).
declare module "virtual:data-files" {
  const files: Record<string, string>;
  export default files;
}
