// Starlight 0.43 no longer ships a type declaration for its virtual modules.
// This file types the ones the Header override and its local Search component read.
declare module "virtual:starlight/user-config" {
  const config: { pagefind: unknown };
  export default config;
}

declare module "virtual:starlight/project-context" {
  const project: { trailingSlash: "always" | "never" };
  export default project;
}

declare module "virtual:starlight/pagefind-config" {
  export const pagefindUserConfig:
    | Record<string, unknown>
    | undefined;
}
