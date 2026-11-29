import type { WorkspaceContext } from "./workspaceContext";
export async function getWorkspaceContext(
  userId: string,
): Promise<WorkspaceContext | null> {
  try {
    return JSON.parse(sessionStorage.getItem(`workspace-${userId}`) || "null");
  } catch {
    return null;
  }
}
export async function setWorkspaceContext(
  userId: string,
  context: WorkspaceContext,
) {
  sessionStorage.setItem(`workspace-${userId}`, JSON.stringify(context));
}
