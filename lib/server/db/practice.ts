import "server-only";
import { cookies } from "next/headers";

// Only the authenticated manager can opt in. The cookie never grants access.
export async function practiceSelected() {
  return (await cookies()).get("ksops-practice")?.value === "view";
}
