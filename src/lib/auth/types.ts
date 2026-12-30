export type AdminContext = {
  user: {
    id: string;
    email: string | undefined;
  } | null;
  isAllowedAdmin: boolean;
  authEnabled: boolean;
  /** False when auth could not distinguish an anonymous visit from a signed-in session. */
  identityResolved?: boolean;
};

export type AdminViewMode = "public" | "admin";
