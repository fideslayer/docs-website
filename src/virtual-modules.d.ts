// Starlight 0.43 no longer ships a type declaration for its virtual modules.
// This file types the one that the Header override reads.
declare module "virtual:starlight/user-config" {
  const config: { pagefind: unknown };
  export default config;
}
