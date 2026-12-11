export async function redirectToSignIn() {
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Could not clear the expired session.");

  // Clear the HttpOnly cookie before loading the sign-in page with a fresh route cache.
  window.location.replace("/login");
}
